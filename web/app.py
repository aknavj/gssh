import asyncio
import ipaddress
import os
import socket
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent
PROBE_TIMEOUT_SECONDS = float(os.getenv("PROBE_TIMEOUT_SECONDS", "2.0"))

app = FastAPI(title="Aknavj Arcade", version="1.0.0")


@app.get("/")
async def root() -> FileResponse:
    return FileResponse(BASE_DIR / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/app.js")
async def app_js() -> FileResponse:
    return FileResponse(BASE_DIR / "app.js", headers={"Cache-Control": "no-cache"})


@app.get("/servers.js")
async def servers_js() -> FileResponse:
    return FileResponse(BASE_DIR / "servers.js", headers={"Cache-Control": "no-cache"})


@app.get("/check")
async def check_target(target: str = "", proto: str = "tcp") -> dict[str, Any]:
    if not target or ":" not in target:
        raise HTTPException(status_code=400, detail="target must be host:port")

    host, _, port_str = target.rpartition(":")
    try:
        port = int(port_str)
        if not (1 <= port <= 65535):
            raise ValueError
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid port")

    # SSRF guard: only allow probing private/LAN addresses
    try:
        ip = ipaddress.ip_address(host)
        if not (ip.is_private or ip.is_loopback):
            raise HTTPException(status_code=403, detail="Only private network targets are allowed")
    except ValueError:
        raise HTTPException(status_code=400, detail="host must be an IP address")

    loop = asyncio.get_running_loop()

    def _udp_query(packet: bytes, validate) -> bool:
        """Send a UDP query packet; return True only if a valid response is received."""
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(PROBE_TIMEOUT_SECONDS)
        try:
            sock.sendto(packet, (host, port))
            data = sock.recv(1400)
            return validate(data)
        except (socket.timeout, ConnectionRefusedError, OSError):
            return False
        finally:
            sock.close()

    if proto == "gamespy":
        # GameSpy protocol (AVP2, LithTech) — expects \gamename\ in response
        alive = await loop.run_in_executor(
            None, _udp_query,
            b"\\status\\",
            lambda d: len(d) > 0,
        )
    elif proto == "source":
        # Source Engine A2S_INFO — newer servers (L4D2, CS2) require a challenge handshake
        def _source_query() -> bool:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.settimeout(PROBE_TIMEOUT_SECONDS)
            try:
                query = b"\xFF\xFF\xFF\xFF\x54Source Engine Query\x00"
                sock.sendto(query, (host, port))
                data = sock.recv(1400)
                if not data:
                    return False
                # Direct A2S_INFO response (0x49) — older servers respond immediately
                if data[:5] == b"\xFF\xFF\xFF\xFF\x49":
                    return True
                # S2C_CHALLENGE (0x41) — newer servers require challenge appended to retry
                if data[:5] == b"\xFF\xFF\xFF\xFF\x41" and len(data) >= 9:
                    challenge = data[5:9]
                    sock.sendto(query + challenge, (host, port))
                    data = sock.recv(1400)
                    return data[:5] == b"\xFF\xFF\xFF\xFF\x49"
                # Accept any valid OOB packet header as alive
                return data[:4] == b"\xFF\xFF\xFF\xFF"
            except (socket.timeout, ConnectionRefusedError, OSError):
                return False
            finally:
                sock.close()
        alive = await loop.run_in_executor(None, _source_query)
    elif proto == "quake":
        # Quake 3 engine (Q3, JK2, JK3, UT4, Quake Live) — response contains statusResponse;
        # some ioquake3 builds respond with a challenge OOB packet instead, so also accept
        # any valid OOB header (0xFFFFFFFF prefix) as alive.
        alive = await loop.run_in_executor(
            None, _udp_query,
            b"\xFF\xFF\xFF\xFFgetstatus\n",
            lambda d: b"statusResponse" in d or b"infoResponse" in d or d[:4] == b"\xFF\xFF\xFF\xFF",
        )
    elif proto == "unreal":
        # Unreal Engine (UE1/2/3) — GameSpy-compatible query on game_port or game_port+1
        def _unreal_query() -> bool:
            for query_port in (port, port + 1):
                sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                sock.settimeout(PROBE_TIMEOUT_SECONDS / 2)
                try:
                    sock.sendto(b"\\status\\", (host, query_port))
                    data = sock.recv(1400)
                    if len(data) > 0:
                        return True
                except (socket.timeout, ConnectionRefusedError, OSError):
                    pass
                finally:
                    sock.close()
            return False
        alive = await loop.run_in_executor(None, _unreal_query)
    elif proto == "udp":
        # Generic UDP — timeout = alive heuristic (best-effort, no service check)
        def _udp_generic() -> bool:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.settimeout(PROBE_TIMEOUT_SECONDS)
            try:
                sock.sendto(b"\xFF\xFF\xFF\xFF", (host, port))
                sock.recv(256)
                return True
            except socket.timeout:
                return True
            except (ConnectionRefusedError, OSError):
                return False
            finally:
                sock.close()
        alive = await loop.run_in_executor(None, _udp_generic)
    else:
        # TCP connect (default)
        def _tcp_connect() -> bool:
            try:
                with socket.create_connection((host, port), timeout=PROBE_TIMEOUT_SECONDS):
                    pass
                return True
            except OSError:
                return False
        alive = await loop.run_in_executor(None, _tcp_connect)

    return {"alive": alive, "message": f"{host}:{port} {'reachable' if alive else 'unreachable'} ({proto})"}


# Serve all other static files (app.js, servers.js, styles.css, info/*, etc.)
app.mount("/", StaticFiles(directory=BASE_DIR), name="static")
