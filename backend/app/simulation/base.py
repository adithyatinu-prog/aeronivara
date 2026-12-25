"""Base interfaces, scenario definitions, and fault catalog for the simulation engine."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Dict, List, Optional
from app.core.models import TelemetryFrame


@dataclass(frozen=True)
class ScheduledFault:
    """A fault scheduled to activate at a specific simulation time."""

    fault_type: str
    trigger_at_sec: float
    severity_override: Optional[str] = None


@dataclass(frozen=True)
class ScenarioDefinition:
    """Definition of a repeatable simulation scenario."""

    scenario_id: str
    name: str
    description: str
    initial_altitude_ft: float = 12000.0
    initial_airspeed_kts: float = 185.0
    initial_heading_deg: float = 90.0
    scheduled_faults: List[ScheduledFault] = field(default_factory=list)


FAULT_CATALOG: Dict[str, str] = {
    "engine_overtemp": "Simulated Engine Overtemperature & Oil Pressure Drop",
    "electrical_bus_drop": "Simulated Main Electrical Bus Undervoltage",
    "hydraulic_pressure_loss": "Simulated Hydraulic System Pressure Loss",
    "comm_loss": "Simulated VHF/ATC Communication Loss",
    "nav_sensor_loss": "Simulated Navigation & GPS Sensor Unavailability",
    "airspeed_sensor_conflict": "Simulated Pitot/Airspeed Sensor Disagreement",
    "pilot_unresponsive": "Simulated Sustained Pilot Non-Responsiveness",
    "pilot_high_workload": "Simulated High Pilot Workload & Delayed Responses",
}


SCENARIOS: Dict[str, ScenarioDefinition] = {
    "normal_flight": ScenarioDefinition(
        scenario_id="normal_flight",
        name="Scenario 1: Normal Flight",
        description="All simulated aircraft systems and pilot responsiveness operate within nominal ranges.",
        scheduled_faults=[],
    ),
    "pilot_incapacitation": ScenarioDefinition(
        scenario_id="pilot_incapacitation",
        name="Scenario 2: Pilot Incapacitation (Simulated)",
        description=(
            "Simulates sustained pilot non-responsiveness after 6 seconds of cruise. "
            "Demonstrates confirmation windows without medical diagnosis."
        ),
        scheduled_faults=[ScheduledFault("pilot_unresponsive", 6.0)],
    ),
    "engine_abnormality": ScenarioDefinition(
        scenario_id="engine_abnormality",
        name="Scenario 3: Engine Abnormality",
        description="Simulates rising engine temperature and oil pressure degradation starting at t=5s.",
        scheduled_faults=[ScheduledFault("engine_overtemp", 5.0)],
    ),
    "electrical_failure": ScenarioDefinition(
        scenario_id="electrical_failure",
        name="Scenario 4: Electrical System Failure",
        description=(
            "Simulates main bus voltage drop with backup battery engagement at t=5s, "
            "followed by navigation sensor loss at t=11s."
        ),
        scheduled_faults=[
            ScheduledFault("electrical_bus_drop", 5.0),
            ScheduledFault("nav_sensor_loss", 11.0),
        ],
    ),
    "hydraulic_abnormality": ScenarioDefinition(
        scenario_id="hydraulic_abnormality",
        name="Scenario 5: Hydraulic System Abnormality",
        description="Simulates progressive hydraulic pressure loss starting at t=5s.",
        scheduled_faults=[ScheduledFault("hydraulic_pressure_loss", 5.0)],
    ),
    "communication_failure": ScenarioDefinition(
        scenario_id="communication_failure",
        name="Scenario 6: Communication Failure",
        description="Simulates loss of VHF/ATC communication availability at t=5s.",
        scheduled_faults=[ScheduledFault("comm_loss", 5.0)],
    ),
    "multiple_simultaneous_failures": ScenarioDefinition(
        scenario_id="multiple_simultaneous_failures",
        name="Scenario 7: Multiple Simultaneous Failures",
        description=(
            "Staggered multi-system emergency: electrical bus drop (t=4s), engine overtemp (t=8s), "
            "navigation sensor loss (t=12s), and rising pilot workload (t=15s)."
        ),
        scheduled_faults=[
            ScheduledFault("electrical_bus_drop", 4.0),
            ScheduledFault("engine_overtemp", 8.0),
            ScheduledFault("nav_sensor_loss", 12.0),
            ScheduledFault("pilot_high_workload", 15.0),
        ],
    ),
    "sensor_failure": ScenarioDefinition(
        scenario_id="sensor_failure",
        name="Scenario 8: Sensor Failure & Conflict",
        description=(
            "Simulates an unreliable airspeed sensor disagreement at t=5s and missing navigation sensor at t=10s."
        ),
        scheduled_faults=[
            ScheduledFault("airspeed_sensor_conflict", 5.0),
            ScheduledFault("nav_sensor_loss", 10.0),
        ],
    ),
    "high_pilot_workload": ScenarioDefinition(
        scenario_id="high_pilot_workload",
        name="Scenario 9: High Pilot Workload",
        description="Simulates increasing cognitive workload, delayed responses, and occasional missed acknowledgements.",
        scheduled_faults=[ScheduledFault("pilot_high_workload", 4.0)],
    ),
}


class FlightSimulatorAdapter(ABC):
    """Abstract interface for flight dynamics & telemetry simulation adapters."""

    @property
    @abstractmethod
    def backend_name(self) -> str:
        """Identifier of the simulation backend."""

    @abstractmethod
    def reset(self, session_id: str, scenario: ScenarioDefinition, seed: int) -> None:
        """Reset simulation state to the beginning of a scenario."""

    @abstractmethod
    def step(self, dt_sec: float) -> TelemetryFrame:
        """Advance simulation by dt_sec and return the latest telemetry frame."""

    @abstractmethod
    def inject_fault(self, fault_type: str) -> bool:
        """Inject a named fault into the running simulation."""

    @abstractmethod
    def clear_fault(self, fault_type: str) -> bool:
        """Clear a previously injected fault."""

    @abstractmethod
    def get_active_injected_faults(self) -> List[str]:
        """Return currently active injected fault identifiers."""

    @abstractmethod
    def get_pilot_signals(self) -> Dict[str, float | int]:
        """Return simulated pilot responsiveness signals."""

    @abstractmethod
    def set_pilot_mode(self, mode: str) -> None:
        """Set simulated pilot mode: normal, delayed, missed_ack, unresponsive."""
