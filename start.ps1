# AeroNivara Windows Launch Script
# Installs dependencies if missing, then starts Backend (8000) and Frontend (5173).

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Test-Path "$Root\.env")) {
    Copy-Item "$Root\.env.example" "$Root\.env"
    Write-Host "Created .env from .env.example"
}

if (-not (Test-Path "$Root\backend\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..."
    python -m venv "$Root\backend\.venv"
    & "$Root\backend\.venv\Scripts\pip.exe" install -r "$Root\backend\requirements.txt"
}

if (-not (Test-Path "$Root\frontend\node_modules")) {
    Write-Host "Installing frontend dependencies..."
    Push-Location "$Root\frontend"
    npm install
    Pop-Location
}

Write-Host "Starting AeroNivara Backend on http://127.0.0.1:8000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

Write-Host "Starting AeroNivara Frontend on http://localhost:5173 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm run dev"

Write-Host "AeroNivara launched! Open http://localhost:5173 in your browser."
