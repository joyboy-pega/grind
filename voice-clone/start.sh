#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
  echo "Creating Python 3.11 virtual environment..."
  /opt/homebrew/bin/python3.11 -m venv .venv
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r requirements.txt
fi

echo "Starting VoiceForge on http://localhost:8000"
exec .venv/bin/uvicorn backend.app:app --host 0.0.0.0 --port 8000
