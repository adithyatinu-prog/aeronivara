# Changelog

All notable changes to AeroNivara are documented in this file.

## [0.2.0] — 2026-12-25 (Phase 2)
### Added
- Session Replay Timeline Scrubber (play/pause, range scrub, jump to event).
- Custom Scenario Builder with fault selection, start times, severity overrides, and JSON validation/import/export.
- Interactive SVG Fault Dependency Graph with clickable edges showing explicit rules and live status.
- Alert prioritisation and grouping engine that never hides an active fault.
- Simulation Evaluation page measuring real detection delays, false alarms, and missed faults across all 9 scenarios.
- After-Action PDF report export (`?fmt=pdf`, pure-Python PDF 1.4 generator).
- 3-minute Guided Demo walkthrough mode.
- Windows (`start.ps1`) and Linux/macOS (`start.sh`) launch scripts.
- GitHub Actions CI, CodeQL workflow, Dependabot, issue/PR templates, and `CONTRIBUTING.md`.

### Security
- Added optional constant-time token auth (`AERONIVARA_API_TOKEN`) for state-changing and upload endpoints.
- Added WebSocket `Origin` validation, rate limiting, and JSON request body size limits.
- Added upload magic-byte verification (PDF `%PDF-` / binary check), random UUID stored filenames, and PDF page limits.
- Wrapped retrieved reference document excerpts in `<untrusted_reference_data>` tags to mitigate prompt injection.
- Added security response headers and safe global exception handler (no stack traces leaked).
- Hardened Dockerfile with pinned base image and non-root `aeronivara` user.

## [0.1.0] — 2026-12-24 (Phase 1)
### Added
- Initial AeroNivara research prototype with deterministic simulator, 9 emergency scenarios, multi-fault correlation engine, pilot responsiveness simulator, IsolationForest predictive analysis, TF-IDF knowledge base, grounded AI assistant, SQLite persistence, FastAPI/WebSocket backend, and React/Three.js/Recharts dashboard.
