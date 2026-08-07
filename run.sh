#!/bin/bash
set -euo pipefail

SERVER_USER="hldm"
INSTALL_DIR="/home/${SERVER_USER}/server"
CFG_DIR="$(dirname "$0")/conf"

SERVER_PORT=27015
MAX_PLAYERS=16
MAP_NAME="crossfire"

exec "${INSTALL_DIR}/hlds_linux" \
    -game valve \
    -port "${SERVER_PORT}" \
    +maxplayers "${MAX_PLAYERS}" \
    +map "${MAP_NAME}" \
    +servercfgfile "${CFG_DIR}/server.cfg"
