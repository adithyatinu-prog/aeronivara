# Security Policy — AeroNivara

## Scope & Research Disclaimer
AeroNivara is an academic and research simulation prototype. It must NEVER be connected to operational aircraft systems or used for real-world flight operations.

## Implemented Security Controls
- **No Hardcoded Credentials**: All configuration is loaded via environment variables (`.env` is gitignored; `.env.example` contains placeholders only).
- **No Paid External APIs Required**: Core intelligence, simulation, and AI explanation operate locally without external cloud APIs.
- **Upload Validation**:
  - Allowed file extensions are restricted to `.pdf`, `.txt`, and `.md`.
  - Uploaded filenames are sanitized via `sanitize_filename()` to prevent directory traversal (`../`).
  - Maximum upload size is enforced (`AERONIVARA_MAX_UPLOAD_MB`, default 10 MB).
  - Uploaded files are parsed as text only (using `pypdf`) and are never executed.
- **Input Validation**: All REST endpoints validate inputs using Pydantic models with explicit bounds and patterns.
- **CORS**: Configured explicitly via `AERONIVARA_CORS_ORIGINS` rather than wildcard credentials.
- **No Biometric Storage**: Pilot monitoring uses purely simulated indicators and does not store personal biometric data.

## Reporting a Vulnerability
Please open a private security advisory or issue in the project repository with reproduction steps.
