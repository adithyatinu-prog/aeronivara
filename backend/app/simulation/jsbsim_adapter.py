"""Optional JSBSim flight dynamics adapter with graceful fallback detection."""

from typing import Dict, List

from app.core.models import TelemetryFrame
from app.simulation.base import FlightSimulatorAdapter, ScenarioDefinition
from app.simulation.deterministic_sim import DeterministicFlightSimulator


def is_jsbsim_available() -> bool:
    """Return True if the jsbsim Python package is importable."""
    try:
        import jsbsim  # noqa: F401

        return True
    except ImportError:
        return False


class JSBSimFlightSimulator(FlightSimulatorAdapter):
    """JSBSim-backed flight simulator adapter.

    Wraps JSBSim FDM for core flight kinematics when installed, while delegating
    subsystem fault states (electrical, hydraulic, nav/comm, pilot) to the
    deterministic subsystem model so all 9 emergency scenarios remain supported.
    """

    def __init__(self) -> None:
        import jsbsim  # type: ignore

        self._jsbsim = jsbsim
        self._fdm = jsbsim.FGFDMExec(None)
        self._fdm.set_debug_level(0)
        self._fallback_subsystems = DeterministicFlightSimulator()
        self._loaded = False

    @property
    def backend_name(self) -> str:
        return "jsbsim"

    def reset(self, session_id: str, scenario: ScenarioDefinition, seed: int) -> None:
        self._fallback_subsystems.reset(session_id, scenario, seed)
        self._fdm = self._jsbsim.FGFDMExec(None)
        self._fdm.set_debug_level(0)
        self._loaded = self._fdm.load_model("c172x")
        if self._loaded:
            self._fdm.set_property_value("ic/h-sl-ft", scenario.initial_altitude_ft)
            self._fdm.set_property_value("ic/vc-kts", scenario.initial_airspeed_kts)
            self._fdm.set_property_value("ic/psi-true-deg", scenario.initial_heading_deg)
            self._fdm.run_ic()

    def step(self, dt_sec: float) -> TelemetryFrame:
        frame = self._fallback_subsystems.step(dt_sec)
        if self._loaded:
            steps = max(1, int(dt_sec / 0.01))
            for _ in range(steps):
                self._fdm.run()
            frame.simulator_backend = self.backend_name
            frame.aircraft_model = "JSBSim C172x + Research Subsystems (Illustrative)"
            alt = self._fdm.get_property_value("position/h-sl-ft")
            ias = self._fdm.get_property_value("velocities/vc-kts")
            hdg = self._fdm.get_property_value("attitude/psi-deg")
            pitch = self._fdm.get_property_value("attitude/theta-deg")
            roll = self._fdm.get_property_value("attitude/phi-deg")
            frame.parameters["altitude_ft"].value = round(float(alt), 1)
            frame.parameters["altitude_ft"].source = "jsbsim_fdm"
            frame.parameters["airspeed_kts"].value = round(float(ias), 1)
            frame.parameters["airspeed_kts"].source = "jsbsim_fdm"
            frame.parameters["heading_deg"].value = round(float(hdg) % 360.0, 1)
            frame.parameters["heading_deg"].source = "jsbsim_fdm"
            frame.parameters["pitch_deg"].value = round(float(pitch), 2)
            frame.parameters["pitch_deg"].source = "jsbsim_fdm"
            frame.parameters["roll_deg"].value = round(float(roll), 2)
            frame.parameters["roll_deg"].source = "jsbsim_fdm"
        return frame

    def inject_fault(self, fault_type: str) -> bool:
        return self._fallback_subsystems.inject_fault(fault_type)

    def clear_fault(self, fault_type: str) -> bool:
        return self._fallback_subsystems.clear_fault(fault_type)

    def get_active_injected_faults(self) -> List[str]:
        return self._fallback_subsystems.get_active_injected_faults()

    def get_pilot_signals(self) -> Dict[str, float | int]:
        return self._fallback_subsystems.get_pilot_signals()

    def set_pilot_mode(self, mode: str) -> None:
        self._fallback_subsystems.set_pilot_mode(mode)
