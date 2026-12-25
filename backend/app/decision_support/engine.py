"""Explainable Emergency Decision Support Engine.

Synthesizes telemetry, correlation, pilot monitoring, prediction, and
verified knowledge-base citations into structured crew decision support.
Never issues flight-control commands or autonomous landing instructions.
"""

from typing import List

from app.core.models import (
    Citation,
    CorrelationReport,
    DecisionSupportBrief,
    PilotMonitorState,
    PredictionReport,
    TelemetryFrame,
)
from app.knowledge_base.kb import EmergencyKnowledgeBase


class DecisionSupportEngine:
    """Builds structured, non-authoritative decision support briefs."""

    def __init__(self, kb: EmergencyKnowledgeBase) -> None:
        self._kb = kb

    def build_brief(
        self,
        frame: TelemetryFrame,
        correlation: CorrelationReport,
        pilot: PilotMonitorState,
        prediction: PredictionReport,
    ) -> DecisionSupportBrief:
        confirmed = [
            f"{f.code}: {f.title} ({f.severity.value}, detected t={f.detected_at_sim_sec:.1f}s)"
            for f in correlation.active_faults
            if f.confirmed
        ]

        possible_rel = [
            f"{r.source_fault_code} -> {r.target_fault_code} [{r.relationship_type}, conf={r.confidence:.2f}]: {r.explanation}"
            for r in correlation.relationships
        ]

        # Retrieve relevant synthetic reference passages
        citations: List[Citation] = []
        if correlation.active_faults:
            query_terms = " ".join(f"{f.subsystem} {f.title}" for f in correlation.active_faults)
            citations = self._kb.search(query_terms, top_k=3)

        available_info = [
            f"Flight phase: {frame.flight_phase.value}",
            f"Altitude: {frame.parameters['altitude_ft'].value} ft, IAS: {frame.parameters['airspeed_kts'].value} kts",
            f"Simulation backend: {frame.simulator_backend}",
            f"Pilot workload index: {pilot.workload_level:.2f} ({pilot.responsiveness_state.value})",
            f"Anomaly score: {prediction.anomaly_score:.2f} ({prediction.risk_progression})",
        ]

        missing_info = list(correlation.unknown_information)
        if not citations and correlation.active_faults:
            missing_info.append("No matching reference passage found in current knowledge base.")

        uncertainty = [
            prediction.uncertainty_note,
            pilot.disclaimer,
        ]
        if correlation.conflicting_telemetry:
            uncertainty.extend(correlation.conflicting_telemetry)

        attention_areas: List[str] = []
        for f in correlation.active_faults:
            if f.code == "ENG_OVERTEMP":
                attention_areas.append("Review simulated engine ITT/oil pressure indications and relevant reference checklist.")
            elif f.code == "ELEC_BUS_DROP":
                attention_areas.append("Verify simulated main/backup electrical bus status and non-essential load shedding.")
            elif f.code == "HYD_LOW_PRESSURE":
                attention_areas.append("Monitor simulated hydraulic pressure trend and flight-control surface responsiveness.")
            elif f.code == "COMM_LOSS":
                attention_areas.append("Verify simulated VHF/transponder state and communication loss reference guidance.")
            elif f.code == "NAV_SENSOR_UNAVAILABLE":
                attention_areas.append("Cross-check heading/airspeed instruments; GPS/nav position is unavailable.")
            elif f.code == "SENSOR_IAS_CONFLICT":
                attention_areas.append("Cross-check primary vs backup airspeed indicators before acting on airspeed.")
            elif f.code == "PILOT_UNRESPONSIVE_SIM":
                attention_areas.append("Simulated crew responsiveness alert active; verify crew status per research protocol.")
            elif f.code == "PILOT_HIGH_WORKLOAD":
                attention_areas.append("High simulated workload detected; prioritize critical subsystem monitoring.")

        if not attention_areas:
            attention_areas.append("Continue routine monitoring; all simulated subsystems nominal.")

        return DecisionSupportBrief(
            situation_summary=correlation.summary,
            confirmed_abnormalities=confirmed,
            possible_relationships=possible_rel,
            affected_systems=correlation.affected_subsystems,
            relevant_references=citations,
            available_information=available_info,
            missing_information=missing_info,
            uncertainty_statements=uncertainty,
            crew_attention_areas=attention_areas,
        )
