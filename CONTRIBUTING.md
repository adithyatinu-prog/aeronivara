# Contributing to AeroNivara

Thank you for contributing to AeroNivara!

## Safety Rules (Mandatory)
- AeroNivara is strictly an **academic and research simulation prototype**.
- Do NOT connect to real aircraft systems or issue flight-control commands.
- Do NOT fabricate official FAA, EASA, ICAO, or manufacturer procedures.
- Do NOT require paid external APIs for core functionality.
- Never commit `.env` files, API keys, or biometric data.

## Development Workflow
1. Fork or branch from `main`.
2. Run backend tests: `cd backend && .\.venv\Scripts\python.exe -m pytest -v` (or `pytest -v`).
3. Run frontend checks: `cd frontend && npx tsc --noEmit && npm test && npm run build`.
4. Keep commits small, focused, and descriptive.
5. Open a pull request using the PR template and ensure all CI checks pass.
