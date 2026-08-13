#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/web"

if [[ ! -f .venv/bin/activate ]]; then
    python3 -m venv .venv
fi

source .venv/bin/activate
pip install -q -r requirements.txt

exec uvicorn app:app --host 0.0.0.0 --port 80
