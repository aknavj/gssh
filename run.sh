#!/bin/bash
set -euo pipefail

SERVER_USER="hldm"
INSTALL_DIR="/home/${SERVER_USER}/server"
CFG_DIR="conf"

GAME=valve
GAME_PROC=hlds_linux
SERVER_PORT=27015
MAX_PLAYERS=16
MAP_NAME="crossfire"

cd "${INSTALL_DIR}"
LD_LIBRARY_PATH=".:./bin"
export LD_LIBRARY_PATH
exec "./${GAME_PROC}" \
    -game "${INSTALL_DIR}/${GAME}" \
    -port "${SERVER_PORT}" \
    +maxplayers "${MAX_PLAYERS}" \
    +map "${MAP_NAME}" \
    +servercfgfile "${CFG_DIR}/server.cfg"
