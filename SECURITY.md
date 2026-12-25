# Security Policy — AeroNivara

## Scope & Research Disclaimer
AeroNivara is an academic and research simulation prototype. It must NEVER be connected to operational aircraft systems or used for real-world flight operations.

## Implemented Security Controls (Phase 2 Hardened)
- **Localhost Binding**: Defaults to `127.0.0.1:8000` (backend) and `localhost:5173` (frontend).
- **Strict CORS & WebSocket Origin Validation**: Explicit origins (`AERONIVARA_CORS_ORIGINS`), methods (`GET`, `POST`, `DELETE`), and headers (`Content-Type`, `X-API-Token`, `Authorization`). WebSocket `/ws/telemetry` rejects disallowed `Origin` headers with close code `1008`.
- **Token Auth (Optional for local dev, mandatory when configured)**: Setting `AERONIVARA_API_TOKEN` enforces constant-time (`hmac.compare_digest`) `X-API-Token` or `Authorization: Bearer <token>` authentication on all state-changing and upload endpoints.
- **Rate Limiting & Request Size Limits**: Sliding 60-second per-IP rate limiter (`AERONIVARA_RATE_LIMIT_PER_MIN`, HTTP 429) and non-multipart JSON body limit (1 MB, HTTP 413).
- **Upload Hardening**:
  - Allowed extensions restricted to `.pdf`, `.txt`, and `.md`.
  - Magic-byte/content checks: PDFs must begin with `%PDF-`; text/markdown files must not contain null bytes.
  - Files stored under random UUID filenames (blocking overwrite/traversal); original sanitized name used only for display metadata.
  - PDF page count capped (`AERONIVARA_MAX_PDF_PAGES`, default 100 pages).
  - Size capped (`AERONIVARA_MAX_UPLOAD_MB`, default 10 MB).
- **Prompt Injection Mitigation**: Retrieved knowledge-base excerpts passed to optional Ollama are escaped and wrapped in `<untrusted_reference_data>...</untrusted_reference_data>` tags with explicit system instructions to ignore directives inside document text.
- **Security Headers & Safe Errors**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cache-Control: no-store`. Global exception handler prevents stack traces from leaking in HTTP 500 responses.
- **Container Hardening**: `Dockerfile` uses pinned `python:3.11.11-slim` and runs as non-root user `aeronivara`. `docker-compose.yml` pins `node:22.12.0-alpine`.
- **No Biometric Storage**: Pilot monitoring uses purely simulated indicators and stores no personal biometric data.

## Security Scan Results
- `npm audit --omit=dev`: **0 vulnerabilities** (verified locally).
- Git history secret scan (AWS/OpenAI/GitHub/private key regex): **0 findings** across all commits.
- `bandit`, `pip-audit`, `gitleaks`: **not installed locally** in this environment; `bandit` and `pip-audit` are wired into `.github/workflows/ci.yml`, and CodeQL + Dependabot are configured in `.github/`.

## Reporting a Vulnerability
Please open a private security advisory or issue in the project repository with reproduction steps.
