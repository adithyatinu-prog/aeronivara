"""Explicit subsystem and fault dependency graph for AeroNivara.

Represents only explicitly defined simulation relationships. Never invents
causal links between unrelated subsystems.
"""

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple


@dataclass(frozen=True)
class DependencyEdge:
    source_code: str
    target_code: str
    source_subsystem: str
    target_subsystem: str
    relationship_type: str  # "supported_dependency" or "possible_cascade"
    confidence: float
    explanation: str


KNOWN_DEPENDENCY_EDGES: List[DependencyEdge] = [
    DependencyEdge(
        source_code="ELEC_BUS_DROP",
        target_code="NAV_SENSOR_UNAVAILABLE",
        source_subsystem="electrical",
        target_subsystem="navigation",
        relationship_type="supported_dependency",
        confidence=0.92,
        explanation=(
            "In the simulation model, navigation and GPS receivers are powered by the main avionics bus; "
            "bus undervoltage or load-shedding can render navigation sensors unavailable."
        ),
    ),
    DependencyEdge(
        source_code="ELEC_BUS_DROP",
        target_code="COMM_LOSS",
        source_subsystem="electrical",
        target_subsystem="communication",
        relationship_type="supported_dependency",
        confidence=0.88,
        explanation=(
            "VHF/ATC transceivers depend on electrical bus power; main bus loss or battery conservation "
            "can degrade communication availability."
        ),
    ),
    DependencyEdge(
        source_code="ENG_OVERTEMP",
        target_code="ELEC_BUS_DROP",
        source_subsystem="engine",
        target_subsystem="electrical",
        relationship_type="possible_cascade",
        confidence=0.72,
        explanation=(
            "Engine degradation or RPM drop can reduce engine-driven generator output, "
            "potentially contributing to main electrical bus undervoltage."
        ),
    ),
    DependencyEdge(
        source_code="ENG_OVERTEMP",
        target_code="HYD_LOW_PRESSURE",
        source_subsystem="engine",
        target_subsystem="hydraulic",
        relationship_type="possible_cascade",
        confidence=0.70,
        explanation=(
            "An engine-driven hydraulic pump can lose pressure if engine RPM drops or the engine is secured."
        ),
    ),
    DependencyEdge(
        source_code="SENSOR_IAS_CONFLICT",
        target_code="PILOT_HIGH_WORKLOAD",
        source_subsystem="sensors",
        target_subsystem="pilot_monitoring",
        relationship_type="possible_cascade",
        confidence=0.68,
        explanation=(
            "Conflicting airspeed indications require manual cross-checking, increasing simulated crew workload."
        ),
    ),
    DependencyEdge(
        source_code="ELEC_BUS_DROP",
        target_code="PILOT_HIGH_WORKLOAD",
        source_subsystem="electrical",
        target_subsystem="pilot_monitoring",
        relationship_type="possible_cascade",
        confidence=0.75,
        explanation=(
            "Multiple electrical warnings and load management increase simulated pilot workload."
        ),
    ),
    DependencyEdge(
        source_code="ENG_OVERTEMP",
        target_code="PILOT_HIGH_WORKLOAD",
        source_subsystem="engine",
        target_subsystem="pilot_monitoring",
        relationship_type="possible_cascade",
        confidence=0.78,
        explanation=(
            "Engine thermal/oil abnormalities require immediate crew monitoring, increasing workload."
        ),
    ),
]


class SubsystemDependencyGraph:
    """Directed graph lookup for known simulation fault dependencies."""

    def __init__(self, edges: Optional[List[DependencyEdge]] = None) -> None:
        self._edges = edges if edges is not None else KNOWN_DEPENDENCY_EDGES
        self._by_pair: Dict[Tuple[str, str], DependencyEdge] = {
            (e.source_code, e.target_code): e for e in self._edges
        }

    def find_relationship(self, code_a: str, code_b: str) -> Optional[DependencyEdge]:
        if (code_a, code_b) in self._by_pair:
            return self._by_pair[(code_a, code_b)]
        if (code_b, code_a) in self._by_pair:
            return self._by_pair[(code_b, code_a)]
        return None

    def get_potential_cascades(self, active_codes: List[str]) -> List[DependencyEdge]:
        active_set = set(active_codes)
        return [
            e
            for e in self._edges
            if e.source_code in active_set and e.target_code not in active_set
        ]
