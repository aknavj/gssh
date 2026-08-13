#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SOURCE_DIR="${SCRIPT_DIR}/web"
SERVICE_NAME="gssh-www"
SERVICE_FILE="${SCRIPT_DIR}/cfg/${SERVICE_NAME}.service"
DEPLOY_DIR="/home/web/www"
SERVICE_USER="web"

if [[ $EUID -ne 0 ]]; then
    echo "Run as root: sudo $0" >&2
    exit 1
fi

# Create service user if missing
if ! id "${SERVICE_USER}" &>/dev/null; then
    useradd -m -d "/home/${SERVICE_USER}" -s /bin/bash "${SERVICE_USER}"
    echo "Created user: ${SERVICE_USER}"
fi

# Copy app files to deploy directory
mkdir -p "${DEPLOY_DIR}"
for f in app.py index.html app.js servers.js styles.css requirements.txt; do
    cp "${SOURCE_DIR}/${f}" "${DEPLOY_DIR}/"
done
[[ -d "${SOURCE_DIR}/info" ]] && cp -r "${SOURCE_DIR}/info" "${DEPLOY_DIR}/"
[[ -d "${SOURCE_DIR}/data" ]] && cp -r "${SOURCE_DIR}/data" "${DEPLOY_DIR}/"
chown -R "${SERVICE_USER}:${SERVICE_USER}" "${DEPLOY_DIR}"

# Install systemd service
cp "${SERVICE_FILE}" "/etc/systemd/system/${SERVICE_NAME}.service"
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}"
systemctl restart "${SERVICE_NAME}"

echo "Service ${SERVICE_NAME} installed and started."
systemctl status "${SERVICE_NAME}" --no-pager
