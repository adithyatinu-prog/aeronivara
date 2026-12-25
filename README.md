# AeroNivara — AI-Powered Aircraft Emergency Intelligence & Decision Support System

> **Safety & Research Disclaimer**: AeroNivara is an **academic and research simulation prototype**. It is NOT an aircraft-certified system, operational autopilot, or autonomous landing system, and it must NEVER be connected to real aircraft control systems or used in operational flight. All telemetry, procedures, and recommendations are simulated research demonstrations.

---

## Problem Statement & Motivation
Traditional cockpit warning interfaces often present isolated alerts per subsystem. During compounding emergencies—such as simultaneous electrical, engine, and sensor faults paired with high crew workload—determining how warnings relate to each other increases cognitive load.

**AeroNivara** explores how an explainable AI and multi-fault intelligence layer can combine simulated subsystem telemetry, explicit dependency graphs, pilot responsiveness indicators, predictive anomaly trends, and cited reference documents into a unified situational picture.

---

## System Architecture

```mermaid
flowchart LR
    SIM["Simulation Engine<br/>(JSBSim or Deterministic Adapter)"] --> PROC["Telemetry Processor<br/>(History, Missing, Conflicts)"]
    PROC --> DET["Abnormal Condition Detector"]
    PILOT["Pilot Responsiveness &<br/>Workload Simulator"] --> DET
    DET --> CORR["Multi-Fault Correlation Engine<br/>(Explicit Dependency Graph)"]
    PROC --> PRED["Predictive Analysis<br/>(IsolationForest + Linear Trend)"]
    KB["Emergency Knowledge Base<br/>(PDF/TXT/MD + Page Citations)"] --> DS["Decision Support Engine"]
    CORR --> DS
    PRED --> DS
    PILOT --> DS
    DS --> AI["AI Explanation Engine<br/>(Deterministic Grounded + Optional Ollama)"]
    DS --> WS["WebSocket & REST API<br/>(FastAPI + SQLite)"]
    WS --> UI["React + TypeScript Dashboard<br/>(Recharts + Three.js 3D Twin)"]
```

---

## Technology Stack
- **Backend**: Python 3.11, FastAPI, Pydantic, WebSockets, SQLAlchemy, SQLite
- **Simulation**: JSBSim (optional) + built-in seeded `DeterministicFlightSimulator`
- **AI / ML**: scikit-learn (`IsolationForest`, TF-IDF cosine retrieval), `pypdf`, optional local `Ollama` (works 100% offline without paid APIs)
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, Three.js
- **Testing**: Pytest, Vitest, React Testing Library

---

## Key Features
1. **9 Repeatable Emergency Scenarios** (seeded & deterministic):
   - Scenario 1: Normal Flight
   - Scenario 2: Pilot Incapacitation (Simulated, confirmation-windowed)
   - Scenario 3: Engine Abnormality
   - Scenario 4: Electrical System Failure
   - Scenario 5: Hydraulic System Abnormality
   - Scenario 6: Communication Failure
   - Scenario 7: Multiple Simultaneous Failures (staggered timeline)
   - Scenario 8: Sensor Failure & Airspeed Disagreement
   - Scenario 9: High Pilot Workload
2. **Multi-Fault Correlation Engine & Interactive Dependency Graph**: Evaluates pairwise fault relationships using an explicit dependency graph (`supported_dependency`, `possible_cascade`), and marks unsupported pairs as `unknown` without inventing causal chains. See [MULTI_FAULT_INTELLIGENCE.md](documentation/MULTI_FAULT_INTELLIGENCE.md).
3. **Alert Prioritisation & Grouping**: Groups downstream alerts under supported root-cause faults to reduce alert flood without hiding any active fault.
4. **Interactive 3D Aircraft Digital Twin**: Three.js aircraft model responding live to pitch/roll and subsystem health states, with click-to-inspect component status.
5. **Grounded AI Explanation Assistant**: Answers operator questions using live telemetry, fault correlation, timeline events, and page-cited knowledge-base passages—using deterministic grounded reasoning by default or optional local Ollama.
6. **Replay Scrubber, Scenario Builder & PDF Reports**: Persists sessions, faults, and timeline events in SQLite; supports frame-by-frame timeline scrubbing, custom JSON-validated scenarios, and JSON/CSV/PDF after-action exports.
7. **Evaluation Page**: Measures detection delay, false alarms, and missed faults across the project's own scripted simulation scenarios. **Note:** These evaluation results are generated from AeroNivara's own deterministic scripted scenarios and are **not** real-world aviation accuracy metrics.

---

## Screenshots
Capture and place screenshots in `documentation/screenshots/`:
- `documentation/screenshots/01-dashboard-overview.png` — Main dashboard overview with live telemetry and 3D digital twin
- `documentation/screenshots/02-multiple-failures.png` — Scenario 7 (Multiple Simultaneous Failures) active
- `documentation/screenshots/03-dependency-graph.png` — Interactive fault dependency graph with edge rule detail
- `documentation/screenshots/04-evaluation-page.png` — Scripted scenario evaluation metrics table
- `documentation/screenshots/05-after-action-pdf.png` — Exported after-action PDF report

<!-- Uncomment after saving the PNGs above:
![Dashboard Overview](documentation/screenshots/01-dashboard-overview.png)
![Multiple Simultaneous Failures](documentation/screenshots/02-multiple-failures.png)
![Interactive Dependency Graph](documentation/screenshots/03-dependency-graph.png)
![Evaluation Page](documentation/screenshots/04-evaluation-page.png)
![After-Action PDF Report](documentation/screenshots/05-after-action-pdf.png)
-->

---

## Installation Instructions

### Windows (PowerShell)
```powershell
git clone <your-repo-url> aeronivara
cd aeronivara

# 1. Environment file
Copy-Item .env.example .env

# 2. Backend setup
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt

# 3. Frontend setup
cd frontend
npm install
cd ..
```

### Linux / macOS
```bash
git clone <your-repo-url> aeronivara
cd aeronivara

# 1. Environment file
cp .env.example .env

# 2. Backend setup
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt

# 3. Frontend setup
cd frontend
npm install
cd ..
```

---

## Running the Application

### Launch Backend (Windows)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Launch Frontend (Windows, new terminal)
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173` in your browser.

### Optional: Configuring Local Ollama
AeroNivara works fully offline without Ollama. To enable optional local LLM phrasing:
1. Install Ollama and pull a model (e.g., `ollama pull llama3.2`).
2. Set in `.env`:
   ```env
   AERONIVARA_OLLAMA_ENABLED=true
   AERONIVARA_OLLAMA_BASE_URL=http://localhost:11434
   AERONIVARA_OLLAMA_MODEL=llama3.2
   ```

---

## Running Tests

### Backend Tests (Pytest)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Tests & Build (Vitest + TypeScript)
```powershell
cd frontend
npm test
npm run build
```

---

## Limitations & Safety
Please read [LIMITATIONS.md](documentation/LIMITATIONS.md) and [SECURITY.md](SECURITY.md) before using or extending this project.

## License
MIT License — see [LICENSE](LICENSE).
