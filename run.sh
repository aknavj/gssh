#!/bin/bash
set -euo pipefail

SERVER_USER="hldm"
INSTALL_DIR="/home/${SERVER_USER}/server"
CFG_DIR="conf"

GAME=hl2mp
GAME_PROC=srcds_linux
SERVER_PORT=27015
MAX_PLAYERS=16
MAP_NAME="dm_lockdown"

cd "${INSTALL_DIR}"
LD_LIBRARY_PATH=".:${LD_LIBRARY_PATH:-}" \
sudo -u "${SERVER_USER}" "./${GAME_PROC}" \
    -game "${GAME}" \
    -port "${SERVER_PORT}" \
    +maxplayers "${MAX_PLAYERS}" \
    +map "${MAP_NAME}" \
    +servercfgfile "${CFG_DIR}/server.cfg"
