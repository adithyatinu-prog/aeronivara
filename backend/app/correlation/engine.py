"""Multi-fault correlation engine.

Builds a structured picture of active faults, their temporal sequence,
supported subsystem dependencies, unknown relationships, and conflicting data.
"""

from typing import List

from app.core.models import (
    ActiveFault,
    CorrelationReport,
    FaultRelationship,
    FaultSeverity,
)
from app.correlation.alerts import build_alert_groups
from app.correlation.graph import SubsystemDependencyGraph
from app.telemetry.processor import TelemetryDiagnostics


SEVERITY_RANK = {
    FaultSeverity.LOW: 1,
    FaultSeverity.MODERATE: 2,
    FaultSeverity.HIGH: 3,
    FaultSeverity.CRITICAL: 4,
}


class MultiFaultCorrelationEngine:
    """Correlates simultaneous faults using an explicit dependency graph."""

    def __init__(self, graph: SubsystemDependencyGraph | None = None) -> None:
        self._graph = graph or SubsystemDependencyGraph()

    def correlate(
        self,
        faults: List[ActiveFault],
        diagnostics: TelemetryDiagnostics,
    ) -> CorrelationReport:
        if not faults:
            return CorrelationReport(
                active_faults=[],
                affected_subsystems=[],
                relationships=[],
                potential_consequences=[],
                unknown_information=self._build_unknowns(faults, diagnostics),
                conflicting_telemetry=list(diagnostics.conflicting_signals),
                overall_severity=FaultSeverity.LOW,
                summary="All simulated subsystems operating within nominal parameters.",
            )

        affected_subsystems = sorted({f.subsystem for f in faults})
        relationships: List[FaultRelationship] = []

        # Evaluate pairwise relationships without inventing unsupported causality
        for i in range(len(faults)):
            for j in range(i + 1, len(faults)):
                fa = faults[i]
                fb = faults[j]
                edge = self._graph.find_relationship(fa.code, fb.code)
                if edge is not None:
                    relationships.append(
                        FaultRelationship(
                            source_fault_code=edge.source_code,
                            target_fault_code=edge.target_code,
                            source_subsystem=edge.source_subsystem,
                            target_subsystem=edge.target_subsystem,
                            relationship_type=edge.relationship_type,
                            confidence=edge.confidence,
                            explanation=edge.explanation,
                            is_supported_by_model=True,
                        )
                    )
                else:
                    relationships.append(
                        FaultRelationship(
                            source_fault_code=fa.code,
                            target_fault_code=fb.code,
                            source_subsystem=fa.subsystem,
                            target_subsystem=fb.subsystem,
                            relationship_type="unknown",
                            confidence=0.0,
                            explanation=(
                                f"No supported simulation dependency between {fa.code} ({fa.subsystem}) "
                                f"and {fb.code} ({fb.subsystem}). Treated as independent concurrent events."
                            ),
                            is_supported_by_model=False,
                        )
                    )

        cascades = self._graph.get_potential_cascades([f.code for f in faults])
        potential_consequences = [
            f"If {c.source_code} persists: {c.target_code} ({c.explanation})"
            for c in cascades
        ]

        overall_sev = max(faults, key=lambda f: SEVERITY_RANK[f.severity]).severity
        if len(faults) >= 3 and overall_sev == FaultSeverity.HIGH:
            overall_sev = FaultSeverity.CRITICAL

        ordered_names = " -> ".join(f"{f.code} (t={f.detected_at_sim_sec:.1f}s)" for f in faults)
        supported_count = sum(1 for r in relationships if r.is_supported_by_model)
        unknown_count = sum(1 for r in relationships if not r.is_supported_by_model)

        summary = (
            f"{len(faults)} active condition(s) across {len(affected_subsystems)} subsystem(s): "
            f"[{ordered_names}]. "
            f"Supported relationships: {supported_count}; unknown/independent pairs: {unknown_count}."
        )

        return CorrelationReport(
            active_faults=faults,
            affected_subsystems=affected_subsystems,
            relationships=relationships,
            alert_groups=build_alert_groups(faults, relationships),
            potential_consequences=potential_consequences,
            unknown_information=self._build_unknowns(faults, diagnostics),
            conflicting_telemetry=list(diagnostics.conflicting_signals),
            overall_severity=overall_sev,
            summary=summary,
        )

    @staticmethod
    def _build_unknowns(
        faults: List[ActiveFault],
        diagnostics: TelemetryDiagnostics,
    ) -> List[str]:
        unknowns: List[str] = []
        if diagnostics.missing_parameters:
            unknowns.append(
                f"Missing/unavailable telemetry parameters: {', '.join(diagnostics.missing_parameters)}"
            )
        for f in faults:
            if not f.confirmed:
                unknowns.append(
                    f"{f.code} is unconfirmed ({f.description})"
                )
        return unknowns
