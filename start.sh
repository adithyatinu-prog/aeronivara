#!/usr/bin/env bash
# AeroNivara Linux/macOS Launch Script
# Installs dependencies if missing, then starts Backend (8000) and Frontend (5173).

set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -f "$ROOT/.env" ]; then
  cp "$ROOT/.env.example" "$ROOT/.env"
  echo "Created .env from .env.example"
fi

if [ ! -d "$ROOT/backend/.venv" ]; then
  python3 -m venv "$ROOT/backend/.venv"
  "$ROOT/backend/.venv/bin/pip" install -r "$ROOT/backend/requirements.txt"
fi

if [ ! -d "$ROOT/frontend/node_modules" ]; then
  (cd "$ROOT/frontend" && npm install)
fi

echo "Starting AeroNivara Backend on http://127.0.0.1:8000 ..."
(cd "$ROOT/backend" && ./.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000) &
BACK_PID=$!

echo "Starting AeroNivara Frontend on http://localhost:5173 ..."
(cd "$ROOT/frontend" && npm run dev) &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null || true" EXIT
echo "AeroNivara launched! Open http://localhost:5173 in your browser."
wait
