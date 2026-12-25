# Multi-Fault Intelligence Engine — Technical Specification

## Purpose
Traditional cockpit warning systems often display isolated alerts per subsystem. During compounding emergencies, operators face high cognitive load trying to determine whether warnings are independent or causally linked. AeroNivara's Multi-Fault Intelligence Engine combines rule-based detection with an explicit directed dependency graph to build a structured, auditable situational picture.

## Pipeline Architecture
1. **Telemetry Processor (`backend/app/telemetry/processor.py`)**:
   - Buffers a rolling 120-frame history window.
   - Identifies `UNAVAILABLE` or `None` parameters (missing information).
   - Detects sensor disagreements (e.g., `pitot_adc_1` vs `pitot_adc_2` divergence > 15 kts).
   - Computes parameter rates of change.

2. **Abnormal Condition Detector (`backend/app/detection/detector.py`)**:
   - Evaluates explicit thresholds and records first-detection timestamps (`detected_at_sim_sec`).
   - Distinguishes **confirmed subsystem abnormalities** (`confirmed=True`) from **unconfirmed sensor disagreements** (`confirmed=False, is_sensor_fault=True`) and **missing sensors** (`NAV_SENSOR_UNAVAILABLE`).

3. **Subsystem Dependency Graph (`backend/app/correlation/graph.py`)**:
   - Defines explicit directed edges (`DependencyEdge`) with `relationship_type` (`supported_dependency` or `possible_cascade`), `confidence`, and human-readable `explanation`.
   - Examples:
     - `ELEC_BUS_DROP -> NAV_SENSOR_UNAVAILABLE` (`supported_dependency`, 0.92)
     - `ELEC_BUS_DROP -> COMM_LOSS` (`supported_dependency`, 0.88)
     - `ENG_OVERTEMP -> ELEC_BUS_DROP` (`possible_cascade`, 0.72)

4. **Multi-Fault Correlation Engine (`backend/app/correlation/engine.py`)**:
   - Evaluates every active fault pair `(fa, fb)`.
   - If an edge exists in `SubsystemDependencyGraph`, reports it as a supported relationship or possible cascade.
   - **If no edge exists**, explicitly marks the pair as `unknown` (`is_supported_by_model=False`, `confidence=0.0`) and treats them as independent concurrent events. **Causal chains are never invented.**
   - Surfaces potential cascading consequences for active faults whose downstream targets have not yet failed.
