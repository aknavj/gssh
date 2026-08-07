#!/bin/bash
set -euo pipefail

SERVER_USER="hldm"
SERVER_SERVICE="hl1-server"
SERVER_HOME="/home/${SERVER_USER}"
STEAMCMD_DIR="${SERVER_HOME}/steamcmd"
INSTALL_DIR="${SERVER_HOME}/server"
APP_ID=90

STEAN_PLATFORM_FORCE=linux
STEAM_USER="anonymous"

# Must run as root
if [[ $EUID -ne 0 ]]; then
    echo "Run as root: sudo $0" >&2
    exit 1
fi

# Enable 32-bit architecture (HLDS Linux binary is 32-bit)
dpkg --add-architecture i386
apt-get update -y
apt-get install -y libc6-i386 lib32gcc-s1 lib32stdc++6 curl tar

# Create dedicated server user (skip if already exists)
if ! id "${SERVER_USER}" &>/dev/null; then
    useradd -m -d "${SERVER_HOME}" -s /bin/bash "${SERVER_USER}"
    echo "Created user: ${SERVER_USER}"
fi

# Install steamcmd
if [[ ! -f "${STEAMCMD_DIR}/steamcmd.sh" ]]; then
    sudo -u "${SERVER_USER}" mkdir -p "${STEAMCMD_DIR}"
    sudo -u "${SERVER_USER}" bash -c \
        "curl -sqL 'https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz' \
        | tar -xzf - -C '${STEAMCMD_DIR}'"
    echo "steamcmd installed to ${STEAMCMD_DIR}"
fi

# Download / validate HL1 dedicated server (HLDS, available anonymously)
echo "Downloading HL1 dedicated server (appid ${APP_ID})..."
sudo -u "${SERVER_USER}" "${STEAMCMD_DIR}/steamcmd.sh" \
    +force_install_dir "${INSTALL_DIR}" \
    +login anonymous \
    +app_update ${APP_ID} validate \
    +quit

echo "Setup complete. Server files: ${INSTALL_DIR}"

# Enable 32-bit architecture (required for steamcmd ELF interpreter /lib/ld-linux.so.2)
dpkg --add-architecture i386
apt-get update -y
apt-get install -y libc6-i386 lib32gcc-s1 lib32stdc++6 wine curl tar

# Create dedicated server user (skip if already exists)
if ! id "${SERVER_USER}" &>/dev/null; then
    useradd -m -d "${SERVER_HOME}" -s /bin/bash "${SERVER_USER}"
    echo "Created user: ${SERVER_USER}"
fi

# Install steamcmd
if [[ ! -f "${STEAMCMD_DIR}/steamcmd.sh" ]]; then
    sudo -u "${SERVER_USER}" mkdir -p "${STEAMCMD_DIR}"
    sudo -u "${SERVER_USER}" bash -c \
        "curl -sqL 'https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz' \
        | tar -xzf - -C '${STEAMCMD_DIR}'"
    echo "steamcmd installed to ${STEAMCMD_DIR}"
fi

# Download / validate the HL1 dedicated server (app 90)
# App 90 has no Linux depot - force Windows platform to download the Windows binary (runs via wine)
# steamcmd will prompt for password and Steam Guard code interactively
echo "Downloading HL1 dedicated server (appid ${APP_ID})..."
sudo -u "${SERVER_USER}" "${STEAMCMD_DIR}/steamcmd.sh" \
    +@sSteamCmdForcePlatformType "${STEAM_PLATFORM_FORCE:-}" \
    +force_install_dir "${INSTALL_DIR}" \
    +login "${STEAM_USER}" \
    +app_update ${APP_ID} validate \
    +quit

echo "Setup complete. Server files: ${INSTALL_DIR}"

# Post setup copy from steamcmd linux32 steamclient.so
sudo -u "${SERVER_USER}" mkdir -p "${SERVER_HOME}/.steam"
sudo -u "${SERVER_USER}" cp -R "${STEAMCMD_DIR}/linux32" "${SERVER_HOME}/.steam/sdk32"

# Copy config files to server directory
sudo -u "${SERVER_USER}" cp -R "$(dirname "$0")/conf" "${INSTALL_DIR}/conf"

# Copy service file to systemd directory
sudo -u "${SERVER_USER}" cp "$(dirname "$0")/deploy/${SERVER_SERVICE}.service" "/etc/systemd/system/${SERVER_SERVICE}.service"
sudo -u "${SERVER_USER}" systemctl restart "${SERVER_SERVICE}"
sudo -u "${SERVER_USER}" journalctl -u "${SERVER_SERVICE}" -f