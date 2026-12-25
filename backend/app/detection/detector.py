"""Abnormal condition detection engine.

Detects subsystem abnormalities, sensor faults, and missing telemetry using
explicit, auditable rules while preserving first-detection timestamps.
"""

from typing import Dict, List

from app.core.models import (
    ActiveFault,
    FaultSeverity,
    PilotMonitorState,
    PilotResponsivenessState,
    TelemetryFrame,
)
from app.telemetry.processor import TelemetryDiagnostics


class AbnormalConditionDetector:
    """Rule-based abnormal condition detector."""

    def __init__(self) -> None:
        self._first_seen: Dict[str, float] = {}

    def reset(self) -> None:
        self._first_seen.clear()

    def _get_first_seen(self, code: str, sim_time_sec: float) -> float:
        if code not in self._first_seen:
            self._first_seen[code] = sim_time_sec
        return self._first_seen[code]

    def detect(
        self,
        frame: TelemetryFrame,
        diagnostics: TelemetryDiagnostics,
        pilot_state: PilotMonitorState,
    ) -> List[ActiveFault]:
        faults: List[ActiveFault] = []
        active_codes: set[str] = set()
        p = frame.parameters

        # 1. Engine abnormality
        eng_temp = p["engine_temp_c"].value
        eng_oil = p["engine_oil_pressure_psi"].value
        eng_rpm = p["engine_rpm"].value
        if isinstance(eng_temp, (int, float)) and isinstance(eng_oil, (int, float)):
            if eng_temp > 750.0 or eng_oil < 38.0:
                code = "ENG_OVERTEMP"
                active_codes.add(code)
                sev = FaultSeverity.CRITICAL if (eng_temp > 860.0 or eng_oil < 30.0) else FaultSeverity.HIGH
                evidence = []
                if eng_temp > 750.0:
                    evidence.append(f"Engine ITT {eng_temp} C exceeds 750 C threshold")
                if eng_oil < 38.0:
                    evidence.append(f"Engine oil pressure {eng_oil} psi below 38 psi")
                if isinstance(eng_rpm, (int, float)) and eng_rpm < 1700.0:
                    evidence.append(f"Engine RPM reduced to {eng_rpm} rpm")
                faults.append(
                    ActiveFault(
                        fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                        code=code,
                        title="Engine Thermal / Oil Pressure Abnormality",
                        subsystem="engine",
                        severity=sev,
                        detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                        confirmed=True,
                        is_sensor_fault=False,
                        evidence=evidence,
                        description="Simulated engine parameters indicate thermal and/or lubrication degradation.",
                    )
                )

        # 2. Electrical abnormality
        bus_v = p["bus_voltage_v"].value
        main_elec = p["main_elec_status"].value
        backup_elec = p["backup_elec_status"].value
        if main_elec == "OFFLINE" or (isinstance(bus_v, (int, float)) and bus_v < 25.5):
            code = "ELEC_BUS_DROP"
            active_codes.add(code)
            sev = FaultSeverity.CRITICAL if (isinstance(bus_v, (int, float)) and bus_v < 22.5) else FaultSeverity.HIGH
            evidence = [
                f"Main electrical bus status: {main_elec}",
                f"Bus voltage: {bus_v} V (nominal 28.0 V)",
                f"Backup battery bus: {backup_elec}",
            ]
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="Main Electrical Bus Undervoltage",
                    subsystem="electrical",
                    severity=sev,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=True,
                    is_sensor_fault=False,
                    evidence=evidence,
                    description="Main electrical generation offline or bus voltage below nominal; backup battery active.",
                )
            )

        # 3. Hydraulic abnormality
        hyd_psi = p["hydraulic_pressure_psi"].value
        if isinstance(hyd_psi, (int, float)) and hyd_psi < 2400.0:
            code = "HYD_LOW_PRESSURE"
            active_codes.add(code)
            sev = FaultSeverity.CRITICAL if hyd_psi < 1500.0 else FaultSeverity.MODERATE
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="Hydraulic System Low Pressure",
                    subsystem="hydraulic",
                    severity=sev,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=True,
                    is_sensor_fault=False,
                    evidence=[f"Hydraulic pressure {hyd_psi} psi (nominal 3000 psi)"],
                    description="Simulated hydraulic system pressure below nominal operating band.",
                )
            )

        # 4. Communication loss
        if p["comm_available"].value is False:
            code = "COMM_LOSS"
            active_codes.add(code)
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="VHF / ATC Communication Unavailable",
                    subsystem="communication",
                    severity=FaultSeverity.MODERATE,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=True,
                    is_sensor_fault=False,
                    evidence=[f"ATC datalink status: {p['atc_comm_status'].value}"],
                    description="Simulated aircraft VHF/ATC communication link is unavailable.",
                )
            )

        # 5. Navigation / GPS sensor unavailability
        if p["nav_available"].value is False or p["gps_available"].value is False:
            code = "NAV_SENSOR_UNAVAILABLE"
            active_codes.add(code)
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="Navigation / GPS Sensor Unavailable",
                    subsystem="navigation",
                    severity=FaultSeverity.MODERATE,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=True,
                    is_sensor_fault=True,
                    evidence=[
                        f"nav_available={p['nav_available'].value}",
                        f"gps_available={p['gps_available'].value}",
                        f"Missing parameters: {', '.join(diagnostics.missing_parameters) or 'none'}",
                    ],
                    description="Navigation and GPS position telemetry are unavailable; position cannot be verified.",
                )
            )

        # 6. Conflicting airspeed sensor (distinguished from confirmed aircraft fault)
        if diagnostics.conflicting_signals:
            code = "SENSOR_IAS_CONFLICT"
            active_codes.add(code)
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="Airspeed Sensor Disagreement (Unconfirmed)",
                    subsystem="sensors",
                    severity=FaultSeverity.MODERATE,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=False,
                    is_sensor_fault=True,
                    evidence=list(diagnostics.conflicting_signals),
                    description=(
                        "Primary and backup pitot/ADC airspeed readings disagree. "
                        "Cannot confirm whether airspeed or a single sensor is faulty without cross-check."
                    ),
                )
            )

        # 7. Pilot responsiveness / workload alerts
        if pilot_state.responsiveness_state == PilotResponsivenessState.UNRESPONSIVE_SIMULATED:
            code = "PILOT_UNRESPONSIVE_SIM"
            active_codes.add(code)
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="Simulated Sustained Pilot Non-Responsiveness",
                    subsystem="pilot_monitoring",
                    severity=FaultSeverity.CRITICAL,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=True,
                    is_sensor_fault=False,
                    evidence=[
                        pilot_state.alert_reason or "Sustained missed simulated acknowledgements",
                        f"Response delay: {pilot_state.response_delay_sec}s",
                    ],
                    description="Simulated pilot responsiveness fell below confirmation threshold (not a medical diagnosis).",
                )
            )
        elif pilot_state.workload_level >= 0.7 or pilot_state.responsiveness_state in (
            PilotResponsivenessState.DELAYED,
            PilotResponsivenessState.DEGRADED,
        ):
            code = "PILOT_HIGH_WORKLOAD"
            active_codes.add(code)
            faults.append(
                ActiveFault(
                    fault_id=f"{code}_{int(self._get_first_seen(code, frame.sim_time_sec)*10)}",
                    code=code,
                    title="Elevated Simulated Pilot Workload",
                    subsystem="pilot_monitoring",
                    severity=FaultSeverity.MODERATE,
                    detected_at_sim_sec=self._get_first_seen(code, frame.sim_time_sec),
                    confirmed=True,
                    is_sensor_fault=False,
                    evidence=[
                        f"Workload index: {pilot_state.workload_level:.2f}",
                        f"Response delay: {pilot_state.response_delay_sec:.1f}s",
                    ],
                    description="Simulated crew workload is elevated with delayed response intervals.",
                )
            )

        # Clean up cleared fault timestamps
        for stale in list(self._first_seen.keys()):
            if stale not in active_codes:
                del self._first_seen[stale]

        return sorted(faults, key=lambda f: f.detected_at_sim_sec)
