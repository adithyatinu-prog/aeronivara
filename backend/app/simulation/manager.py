"""Central SimulationManager orchestrating the simulation loop and intelligence pipeline."""

import uuid
from pathlib import Path
from typing import Dict, List, Optional

from app.ai.assistant import AIExplanationEngine
from app.core.config import BASE_DIR, settings
from app.core.models import (
    CorrelationReport,
    DecisionSupportBrief,
    LiveStatePacket,
    PilotMonitorState,
    PredictionReport,
    SimulationStatus,
    TelemetryFrame,
    TimelineEvent,
)
from app.correlation.engine import MultiFaultCorrelationEngine
from app.database.db import DatabaseRepository
from app.decision_support.engine import DecisionSupportEngine
from app.detection.detector import AbnormalConditionDetector
from app.knowledge_base.kb import EmergencyKnowledgeBase
from app.pilot_monitor.monitor import PilotMonitor
from app.prediction.engine import PredictiveAnalysisEngine
from app.simulation.base import FAULT_CATALOG, SCENARIOS, FlightSimulatorAdapter, ScenarioDefinition
from app.simulation.deterministic_sim import DeterministicFlightSimulator
from app.simulation.jsbsim_adapter import JSBSimFlightSimulator, is_jsbsim_available
from app.telemetry.processor import TelemetryProcessor


class SimulationManager:
    """Orchestrates simulation lifecycle, intelligence engines, and persistence."""

    def __init__(self, db: Optional[DatabaseRepository] = None) -> None:
        self.db = db or DatabaseRepository()
        self.jsbsim_available = is_jsbsim_available()
        self.adapter: FlightSimulatorAdapter = self._select_adapter()

        self.processor = TelemetryProcessor(max_history=120)
        self.detector = AbnormalConditionDetector()
        self.correlator = MultiFaultCorrelationEngine()
        self.pilot_monitor = PilotMonitor()
        self.predictor = PredictiveAnalysisEngine()

        kb_dir = BASE_DIR.parent / "knowledge_base"
        self.kb = EmergencyKnowledgeBase(seed_dir=kb_dir if kb_dir.exists() else None)
        self.decision_support = DecisionSupportEngine(self.kb)
        self.ai_assistant = AIExplanationEngine(self.kb)

        self.running: bool = False
        self.paused: bool = False
        self.speed_multiplier: float = 1.0
        self.scenario_id: str = "normal_flight"
        self.seed: int = 42
        self.session_id: str = self._new_session_id()

        self._timeline: List[TimelineEvent] = []
        self._recorded_fault_ids: set[str] = set()
        self._last_pilot_alert: bool = False
        self._ollama_available: bool = False
        self._custom_scenarios: Dict[str, ScenarioDefinition] = {}
        self._severity_overrides: Dict[str, str] = {}

        self.latest_frame: TelemetryFrame
        self.latest_correlation: CorrelationReport
        self.latest_pilot: PilotMonitorState
        self.latest_prediction: PredictionReport
        self.latest_brief: DecisionSupportBrief

        self.reset(scenario_id=self.scenario_id, seed=self.seed)

    def _select_adapter(self) -> FlightSimulatorAdapter:
        if settings.use_jsbsim == "true" and self.jsbsim_available:
            return JSBSimFlightSimulator()
        if settings.use_jsbsim == "auto" and self.jsbsim_available:
            return JSBSimFlightSimulator()
        return DeterministicFlightSimulator()

    @staticmethod
    def _new_session_id() -> str:
        return f"sim_{uuid.uuid4().hex[:10]}"

    def _record_event(
        self,
        category: str,
        severity: str,
        title: str,
        details: str,
        sim_time_sec: float,
        subsystem: Optional[str] = None,
    ) -> None:
        ev = TimelineEvent(
            event_id=f"ev_{uuid.uuid4().hex[:10]}",
            sim_time_sec=round(sim_time_sec, 2),
            category=category,
            severity=severity,
            title=title,
            details=details,
            subsystem=subsystem,
        )
        self._timeline.append(ev)
        self.db.save_timeline_event(self.session_id, ev)

    def register_custom_scenario(self, scenario: ScenarioDefinition) -> None:
        self._custom_scenarios[scenario.scenario_id] = scenario

    def delete_custom_scenario(self, scenario_id: str) -> bool:
        return self._custom_scenarios.pop(scenario_id, None) is not None

    def get_scenario(self, scenario_id: str) -> Optional[ScenarioDefinition]:
        return SCENARIOS.get(scenario_id) or self._custom_scenarios.get(scenario_id)

    def list_all_scenarios(self) -> Dict[str, ScenarioDefinition]:
        merged = dict(SCENARIOS)
        merged.update(self._custom_scenarios)
        return merged

    def list_custom_scenarios(self) -> List[ScenarioDefinition]:
        return list(self._custom_scenarios.values())

    def reset(self, scenario_id: Optional[str] = None, seed: Optional[int] = None) -> LiveStatePacket:
        if self.session_id:
            self.db.end_session(self.session_id)

        if scenario_id and self.get_scenario(scenario_id) is not None:
            self.scenario_id = scenario_id
        if seed is not None:
            self.seed = seed

        scenario = self.get_scenario(self.scenario_id) or SCENARIOS["normal_flight"]
        self.scenario_id = scenario.scenario_id
        self._severity_overrides = {
            sf.fault_type: sf.severity_override
            for sf in scenario.scheduled_faults
            if sf.severity_override
        }
        self.session_id = self._new_session_id()
        self.running = False
        self.paused = False

        self.adapter.reset(self.session_id, scenario, self.seed)
        self.processor.reset()
        self.detector.reset()
        self.pilot_monitor.reset()
        self._timeline.clear()
        self._recorded_fault_ids.clear()
        self._last_pilot_alert = False

        self.db.create_session(
            session_id=self.session_id,
            scenario_id=scenario.scenario_id,
            scenario_name=scenario.name,
            seed=self.seed,
            simulator_backend=self.adapter.backend_name,
        )
        self._record_event(
            category="simulation",
            severity="info",
            title=f"Session Initialized: {scenario.name}",
            details=f"Seed={self.seed}, Backend={self.adapter.backend_name}",
            sim_time_sec=0.0,
        )

        # Evaluate initial frame at t=0
        return self._evaluate_step(dt_sec=0.0)

    def start(self) -> None:
        if not self.running:
            self.running = True
            self.paused = False
            self._record_event(
                category="simulation",
                severity="info",
                title="Simulation Started",
                details=f"Scenario '{self.scenario_id}' running at {self.speed_multiplier}x",
                sim_time_sec=self.latest_frame.sim_time_sec,
            )

    def pause(self) -> None:
        if self.running and not self.paused:
            self.paused = True
            self._record_event(
                category="simulation",
                severity="info",
                title="Simulation Paused",
                details=f"Paused at t={self.latest_frame.sim_time_sec:.1f}s",
                sim_time_sec=self.latest_frame.sim_time_sec,
            )

    def resume(self) -> None:
        if self.running and self.paused:
            self.paused = False
            self._record_event(
                category="simulation",
                severity="info",
                title="Simulation Resumed",
                details=f"Resumed at t={self.latest_frame.sim_time_sec:.1f}s",
                sim_time_sec=self.latest_frame.sim_time_sec,
            )

    def set_speed(self, multiplier: float) -> None:
        self.speed_multiplier = max(0.25, min(8.0, float(multiplier)))

    def inject_fault(self, fault_type: str) -> bool:
        ok = self.adapter.inject_fault(fault_type)
        if ok:
            self._record_event(
                category="simulation",
                severity="warning",
                title=f"Injected Fault: {fault_type}",
                details=FAULT_CATALOG.get(fault_type, fault_type),
                sim_time_sec=self.latest_frame.sim_time_sec,
            )
            self._evaluate_step(dt_sec=0.0)
        return ok

    def clear_fault(self, fault_type: str) -> bool:
        ok = self.adapter.clear_fault(fault_type)
        if ok:
            self._record_event(
                category="simulation",
                severity="info",
                title=f"Cleared Fault: {fault_type}",
                details=f"Cleared {fault_type} at t={self.latest_frame.sim_time_sec:.1f}s",
                sim_time_sec=self.latest_frame.sim_time_sec,
            )
            self._evaluate_step(dt_sec=0.0)
        return ok

    def set_pilot_mode(self, mode: str) -> None:
        self.adapter.set_pilot_mode(mode)
        self._record_event(
            category="pilot",
            severity="info",
            title=f"Pilot Simulation Mode: {mode}",
            details=f"Simulated pilot responsiveness mode set to '{mode}'",
            sim_time_sec=self.latest_frame.sim_time_sec,
            subsystem="pilot_monitoring",
        )
        self._evaluate_step(dt_sec=0.0)

    def tick(self) -> LiveStatePacket:
        dt = settings.sim_tick_interval_sec * self.speed_multiplier
        return self._evaluate_step(dt_sec=dt)

    def _evaluate_step(self, dt_sec: float) -> LiveStatePacket:
        frame = self.adapter.step(dt_sec)
        diagnostics = self.processor.process(frame)
        pilot_state = self.pilot_monitor.evaluate(self.adapter.get_pilot_signals())
        faults = self.detector.detect(frame, diagnostics, pilot_state)
        if self._severity_overrides:
            from app.core.models import FaultSeverity
            from app.evaluation.runner import EXPECTED_FAULT_CODE

            code_override = {
                EXPECTED_FAULT_CODE[ft]: sev
                for ft, sev in self._severity_overrides.items()
                if ft in EXPECTED_FAULT_CODE and sev in {s.value for s in FaultSeverity}
            }
            for f in faults:
                if f.code in code_override:
                    f.severity = FaultSeverity(code_override[f.code])
        correlation = self.correlator.correlate(faults, diagnostics)
        prediction = self.predictor.analyze(self.processor.get_history())
        brief = self.decision_support.build_brief(frame, correlation, pilot_state, prediction)

        # Log newly detected faults
        for f in faults:
            if f.fault_id not in self._recorded_fault_ids:
                self._recorded_fault_ids.add(f.fault_id)
                self.db.save_fault_event(self.session_id, f)
                self._record_event(
                    category="fault",
                    severity=f.severity.value,
                    title=f"Detected: {f.title} ({f.code})",
                    details="; ".join(f.evidence),
                    sim_time_sec=f.detected_at_sim_sec,
                    subsystem=f.subsystem,
                )

        if pilot_state.alert_active and not self._last_pilot_alert:
            self._record_event(
                category="pilot",
                severity="warning",
                title=f"Pilot Responsiveness Alert ({pilot_state.responsiveness_state.value})",
                details=pilot_state.alert_reason or "Elevated simulated pilot workload",
                sim_time_sec=frame.sim_time_sec,
                subsystem="pilot_monitoring",
            )
        self._last_pilot_alert = pilot_state.alert_active

        if dt_sec > 0:
            self.db.save_telemetry_snapshot(frame)

        self.latest_frame = frame
        self.latest_correlation = correlation
        self.latest_pilot = pilot_state
        self.latest_prediction = prediction
        self.latest_brief = brief

        return self.get_live_packet()

    def get_status(self) -> SimulationStatus:
        sc = self.get_scenario(self.scenario_id) or SCENARIOS["normal_flight"]
        return SimulationStatus(
            session_id=self.session_id,
            running=self.running,
            paused=self.paused,
            speed_multiplier=self.speed_multiplier,
            scenario_id=self.scenario_id,
            scenario_name=sc.name,
            seed=self.seed,
            sim_time_sec=self.latest_frame.sim_time_sec,
            simulator_backend=self.adapter.backend_name,
            jsbsim_available=self.jsbsim_available,
            ollama_available=self._ollama_available,
        )

    def get_live_packet(self) -> LiveStatePacket:
        return LiveStatePacket(
            status=self.get_status(),
            telemetry=self.latest_frame,
            correlation=self.latest_correlation,
            pilot=self.latest_pilot,
            prediction=self.latest_prediction,
            decision_support=self.latest_brief,
            recent_events=self._timeline[-40:],
        )

    def get_timeline(self) -> List[TimelineEvent]:
        return list(self._timeline)

    def get_history_frames(self, limit: int = 60) -> List[TelemetryFrame]:
        return self.processor.get_history(limit=limit)

    async def refresh_ollama_status(self) -> bool:
        self._ollama_available = await self.ai_assistant.check_ollama_available()
        return self._ollama_available
