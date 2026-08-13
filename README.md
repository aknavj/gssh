# gssh — www

Game server status dashboard. Lists LAN game servers with live reachability checks.

## Stack

- FastAPI + uvicorn (backend)
- Vanilla JS + CSS (frontend, no build step)

## Structure

```
www/
  setup.sh          # install service on target machine
  start.sh          # local dev start
  cfg/
    gssh-www.service
  web/
    app.py          # FastAPI app: serves static files + /check probe endpoint
    app.js          # frontend logic
    servers.js      # server list (edit this to add/remove servers)
    index.html
    styles.css
    info/           # per-server markdown detail files
    requirements.txt
    .env.example    # environment variable template
```

## Server list

Edit `web/servers.js`. Each entry:

```js
{
  game: "AvP 2 (2001)",
  endpoint: "192.168.0.23:27888",
  clientVersion: "MSP v2.4",
  passwordProtected: true,
  additionalInfo: "pass: ajavp",
  additionalInfoMarkdown: "./info/avp2-2001.md",
  probeProto: "gamespy",   // tcp | gamespy | source | quake | unreal | udp
  connectUrl: "",
}
```

Supported `probeProto` values:

| Value | Protocol | Games |
|---|---|---|
| `tcp` | TCP connect | Minecraft, WoW |
| `gamespy` | GameSpy `\status\` query | AVP2 |
| `source` | Source A2S_INFO | AVP3, HL1, HL2, L4D2, CS2 |
| `quake` | Quake 3 `getstatus` | Q3, JK2, JK3, Urban Terror |
| `unreal` | Unreal Engine query | DNF2001, DNF2010 |
| `udp` | Generic UDP (timeout=alive) | fallback |

## Deploy

```bash
sudo bash www/setup.sh
```

Creates user `web`, copies files to `/home/web/www`, installs and starts the systemd service on port 80.

## Environment

Copy `web/.env.example` to `web/.env` and fill in values before running:

| Variable | Purpose |
|---|---|
| `SESSION_SECRET` | Secret key for session signing |
| `GATEWAY_API_BASE` | Optional status gateway URL for private checks |


## Local dev

```bash
bash www/start.sh
```

Starts uvicorn from `web/` with venv auto-setup. Open `http://localhost`.

## API endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Serves `index.html` |
| `GET` | `/check?target=HOST:PORT&proto=PROTO` | Probe a server; returns `{"alive": bool}` |
| `GET` | `/<file>` | Static file fallback (JS, CSS, info markdown, etc.) |
