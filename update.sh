#!/bin/bash
set -euo pipefail

SERVER_USER="hldm"
STEAMCMD_DIR="/home/${SERVER_USER}/steamcmd"
INSTALL_DIR="/home/${SERVER_USER}/server"
APP_ID=232370

sudo -u "${SERVER_USER}" "${STEAMCMD_DIR}/steamcmd.sh" \
    +force_install_dir "${INSTALL_DIR}" \
    +login anonymous \
    +app_update ${APP_ID} validate \
    +quit
