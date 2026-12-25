"""Deterministic internal aircraft simulation adapter.

Provides continuous, seeded, physics-inspired telemetry for an illustrative
twin-turboprop research aircraft model when JSBSim is not installed or disabled.
"""

import math
import random
from typing import Dict, List, Set

from app.core.models import (
    FlightPhase,
    ParameterStatus,
    TelemetryFrame,
    TelemetryParameter,
    utc_now,
)
from app.simulation.base import FAULT_CATALOG, FlightSimulatorAdapter, ScenarioDefinition


class DeterministicFlightSimulator(FlightSimulatorAdapter):
    """Seeded deterministic flight simulator adapter."""

    def __init__(self) -> None:
        self._session_id: str = "init"
        self._scenario: ScenarioDefinition = ScenarioDefinition(
            scenario_id="normal_flight",
            name="Scenario 1: Normal Flight",
            description="Nominal flight",
        )
        self._seed: int = 42
        self._rng: random.Random = random.Random(42)
        self._sim_time: float = 0.0
        self._active_faults: Set[str] = set()
        self._triggered_schedule: Set[int] = set()
        self._pilot_mode: str = "normal"

        # State variables (illustrative generic twin-turboprop research values)
        self._altitude_ft: float = 12000.0
        self._vertical_speed_fpm: float = 0.0
        self._airspeed_kts: float = 185.0
        self._airspeed_backup_kts: float = 185.0
        self._heading_deg: float = 90.0
        self._pitch_deg: float = 1.5
        self._roll_deg: float = 0.0
        self._vertical_accel_g: float = 1.0
        self._lat_deg: float = 37.6188
        self._lon_deg: float = -122.3754
        self._flight_phase: FlightPhase = FlightPhase.CRUISE

        # Engine
        self._engine_temp_c: float = 620.0
        self._engine_rpm: float = 1900.0
        self._engine_oil_psi: float = 65.0

        # Electrical
        self._bus_voltage_v: float = 28.0
        self._main_elec_online: bool = True
        self._backup_elec_online: bool = True

        # Hydraulic
        self._hydraulic_psi: float = 3000.0

        # Nav & Comm
        self._nav_available: bool = True
        self._gps_available: bool = True
        self._comm_available: bool = True
        self._last_atc_ack_sec: float = 0.0

        # Pilot simulated signals
        self._pilot_response_delay_sec: float = 1.2
        self._pilot_interaction_freq: float = 12.0
        self._pilot_missed_acks: int = 0
        self._pilot_workload: float = 0.25
        self._ack_timer: float = 0.0

    @property
    def backend_name(self) -> str:
        return "deterministic_internal"

    def reset(self, session_id: str, scenario: ScenarioDefinition, seed: int) -> None:
        self._session_id = session_id
        self._scenario = scenario
        self._seed = seed
        self._rng = random.Random(seed)
        self._sim_time = 0.0
        self._active_faults.clear()
        self._triggered_schedule.clear()
        self._pilot_mode = "normal"

        self._altitude_ft = scenario.initial_altitude_ft
        self._vertical_speed_fpm = 0.0
        self._airspeed_kts = scenario.initial_airspeed_kts
        self._airspeed_backup_kts = scenario.initial_airspeed_kts
        self._heading_deg = scenario.initial_heading_deg
        self._pitch_deg = 1.5
        self._roll_deg = 0.0
        self._vertical_accel_g = 1.0
        self._lat_deg = 37.6188
        self._lon_deg = -122.3754
        self._flight_phase = FlightPhase.CRUISE

        self._engine_temp_c = 620.0
        self._engine_rpm = 1900.0
        self._engine_oil_psi = 65.0

        self._bus_voltage_v = 28.0
        self._main_elec_online = True
        self._backup_elec_online = True

        self._hydraulic_psi = 3000.0

        self._nav_available = True
        self._gps_available = True
        self._comm_available = True
        self._last_atc_ack_sec = 0.0

        self._pilot_response_delay_sec = 1.2
        self._pilot_interaction_freq = 12.0
        self._pilot_missed_acks = 0
        self._pilot_workload = 0.25
        self._ack_timer = 0.0

    def inject_fault(self, fault_type: str) -> bool:
        if fault_type not in FAULT_CATALOG:
            return False
        self._active_faults.add(fault_type)
        if fault_type == "pilot_unresponsive":
            self._pilot_mode = "unresponsive"
        elif fault_type == "pilot_high_workload" and self._pilot_mode == "normal":
            self._pilot_mode = "delayed"
        return True

    def clear_fault(self, fault_type: str) -> bool:
        if fault_type in self._active_faults:
            self._active_faults.remove(fault_type)
            if fault_type in ("pilot_unresponsive", "pilot_high_workload"):
                self._pilot_mode = "normal"
            return True
        return False

    def get_active_injected_faults(self) -> List[str]:
        return sorted(self._active_faults)

    def set_pilot_mode(self, mode: str) -> None:
        if mode in ("normal", "delayed", "missed_ack", "unresponsive"):
            self._pilot_mode = mode
            if mode == "unresponsive":
                self._active_faults.add("pilot_unresponsive")
            elif mode == "normal":
                self._active_faults.discard("pilot_unresponsive")
                self._active_faults.discard("pilot_high_workload")
                self._pilot_missed_acks = 0

    def get_pilot_signals(self) -> Dict[str, float | int]:
        return {
            "response_delay_sec": round(self._pilot_response_delay_sec, 2),
            "interaction_frequency_per_min": round(self._pilot_interaction_freq, 2),
            "missed_acknowledgements": self._pilot_missed_acks,
            "workload_level": round(self._pilot_workload, 3),
        }

    def step(self, dt_sec: float) -> TelemetryFrame:
        self._sim_time += dt_sec

        # Activate any scheduled scenario faults
        for idx, scheduled in enumerate(self._scenario.scheduled_faults):
            if idx not in self._triggered_schedule and self._sim_time >= scheduled.trigger_at_sec:
                self._triggered_schedule.add(idx)
                self.inject_fault(scheduled.fault_type)

        # Gentle atmospheric turbulence
        turb = self._rng.gauss(0.0, 0.35)
        wave = math.sin(self._sim_time * 0.25)

        # Engine dynamics
        if "engine_overtemp" in self._active_faults:
            self._engine_temp_c = min(945.0, self._engine_temp_c + 14.0 * dt_sec + self._rng.uniform(-1.5, 2.5))
            self._engine_rpm = max(1420.0, self._engine_rpm - 22.0 * dt_sec + self._rng.uniform(-5, 5))
            self._engine_oil_psi = max(24.0, self._engine_oil_psi - 2.2 * dt_sec)
            target_vs = -450.0
            target_ias = 158.0
        else:
            self._engine_temp_c += (620.0 - self._engine_temp_c) * 0.15 * dt_sec + self._rng.uniform(-1.0, 1.0)
            self._engine_rpm += (1900.0 - self._engine_rpm) * 0.2 * dt_sec + self._rng.uniform(-3.0, 3.0)
            self._engine_oil_psi += (65.0 - self._engine_oil_psi) * 0.2 * dt_sec + self._rng.uniform(-0.3, 0.3)
            target_vs = 0.0 + 35.0 * wave
            target_ias = 185.0 + 1.5 * math.cos(self._sim_time * 0.15)

        # Electrical dynamics
        if "electrical_bus_drop" in self._active_faults:
            self._main_elec_online = False
            self._backup_elec_online = True
            self._bus_voltage_v = max(21.2, self._bus_voltage_v - 0.65 * dt_sec + self._rng.uniform(-0.08, 0.05))
        else:
            self._main_elec_online = True
            self._bus_voltage_v += (28.0 - self._bus_voltage_v) * 0.25 * dt_sec + self._rng.uniform(-0.04, 0.04)

        # Hydraulic dynamics
        if "hydraulic_pressure_loss" in self._active_faults:
            self._hydraulic_psi = max(950.0, self._hydraulic_psi - 115.0 * dt_sec + self._rng.uniform(-15, 10))
        else:
            self._hydraulic_psi += (3000.0 - self._hydraulic_psi) * 0.25 * dt_sec + self._rng.uniform(-8.0, 8.0)

        # Navigation & communication
        if "nav_sensor_loss" in self._active_faults:
            self._nav_available = False
            self._gps_available = False
        else:
            self._nav_available = True
            self._gps_available = True

        if "comm_loss" in self._active_faults:
            self._comm_available = False
        else:
            self._comm_available = True
            self._last_atc_ack_sec = self._sim_time

        # Flight kinematics
        self._vertical_speed_fpm += (target_vs - self._vertical_speed_fpm) * 0.3 * dt_sec + turb * 15.0
        self._altitude_ft = max(0.0, self._altitude_ft + (self._vertical_speed_fpm / 60.0) * dt_sec)
        self._airspeed_kts += (target_ias - self._airspeed_kts) * 0.25 * dt_sec + self._rng.uniform(-0.4, 0.4)

        if "airspeed_sensor_conflict" in self._active_faults:
            self._airspeed_backup_kts = max(60.0, self._airspeed_kts - 48.0 + self._rng.uniform(-3.0, 3.0))
        else:
            self._airspeed_backup_kts = self._airspeed_kts + self._rng.uniform(-0.5, 0.5)

        ground_speed = max(0.0, self._airspeed_kts + 8.0 * math.sin(self._sim_time * 0.05))
        self._heading_deg = (self._heading_deg + 0.05 * math.sin(self._sim_time * 0.1) * dt_sec) % 360.0
        self._pitch_deg = 1.5 + (self._vertical_speed_fpm / 500.0) * 2.0 + turb * 0.2
        self._roll_deg = 0.8 * math.sin(self._sim_time * 0.2) + turb * 0.3
        self._vertical_accel_g = 1.0 + turb * 0.03

        # Advance position slightly along heading
        rad = math.radians(self._heading_deg)
        dist_nm = (ground_speed / 3600.0) * dt_sec
        self._lat_deg += (dist_nm / 60.0) * math.cos(rad)
        self._lon_deg += (dist_nm / (60.0 * max(0.2, math.cos(math.radians(self._lat_deg))))) * math.sin(rad)

        # Flight phase inference
        if self._vertical_speed_fpm < -250.0:
            self._flight_phase = FlightPhase.DESCENT
        elif self._vertical_speed_fpm > 300.0:
            self._flight_phase = FlightPhase.CLIMB
        else:
            self._flight_phase = FlightPhase.CRUISE

        # Pilot workload & responsiveness simulation
        self._ack_timer += dt_sec
        fault_load = min(0.55, 0.16 * len(self._active_faults))
        if self._pilot_mode == "unresponsive" or "pilot_unresponsive" in self._active_faults:
            self._pilot_response_delay_sec = min(30.0, self._pilot_response_delay_sec + 1.8 * dt_sec)
            self._pilot_interaction_freq = max(0.0, self._pilot_interaction_freq - 2.0 * dt_sec)
            self._pilot_workload = min(1.0, 0.65 + fault_load)
            if self._ack_timer >= 3.0:
                self._pilot_missed_acks += 1
                self._ack_timer = 0.0
        elif self._pilot_mode == "missed_ack":
            self._pilot_response_delay_sec = 6.5 + self._rng.uniform(0.0, 2.0)
            self._pilot_interaction_freq = 4.0 + self._rng.uniform(-0.5, 0.5)
            self._pilot_workload = min(1.0, 0.72 + fault_load)
            if self._ack_timer >= 4.0:
                self._pilot_missed_acks += 1
                self._ack_timer = 0.0
        elif self._pilot_mode == "delayed" or "pilot_high_workload" in self._active_faults:
            self._pilot_response_delay_sec = 4.2 + self._rng.uniform(-0.3, 0.8)
            self._pilot_interaction_freq = 6.5 + self._rng.uniform(-0.5, 0.5)
            self._pilot_workload = min(1.0, 0.78 + fault_load * 0.5)
            if self._ack_timer >= 6.0 and self._rng.random() < 0.35:
                self._pilot_missed_acks += 1
                self._ack_timer = 0.0
        else:
            self._pilot_response_delay_sec = 1.2 + self._rng.uniform(-0.15, 0.2)
            self._pilot_interaction_freq = 12.0 + self._rng.uniform(-1.0, 1.0)
            self._pilot_workload = min(0.95, 0.22 + fault_load)

        now = utc_now()
        eng_warn = self._engine_temp_c > 780.0 or self._engine_oil_psi < 38.0
        elec_warn = (not self._main_elec_online) or self._bus_voltage_v < 24.5
        hyd_warn = self._hydraulic_psi < 2200.0

        params: Dict[str, TelemetryParameter] = {
            "altitude_ft": TelemetryParameter(
                name="altitude_ft",
                value=round(self._altitude_ft, 1),
                unit="ft",
                status=ParameterStatus.NORMAL,
                timestamp=now,
                source="baro_alt_1",
            ),
            "vertical_speed_fpm": TelemetryParameter(
                name="vertical_speed_fpm",
                value=round(self._vertical_speed_fpm, 1),
                unit="fpm",
                status=ParameterStatus.WARNING if abs(self._vertical_speed_fpm) > 400 else ParameterStatus.NORMAL,
                timestamp=now,
                source="vsi_1",
            ),
            "airspeed_kts": TelemetryParameter(
                name="airspeed_kts",
                value=round(self._airspeed_kts, 1),
                unit="kts",
                status=ParameterStatus.WARNING if "airspeed_sensor_conflict" in self._active_faults else ParameterStatus.NORMAL,
                timestamp=now,
                source="pitot_adc_1",
            ),
            "airspeed_backup_kts": TelemetryParameter(
                name="airspeed_backup_kts",
                value=round(self._airspeed_backup_kts, 1),
                unit="kts",
                status=ParameterStatus.ABNORMAL if "airspeed_sensor_conflict" in self._active_faults else ParameterStatus.NORMAL,
                timestamp=now,
                source="pitot_adc_2",
            ),
            "ground_speed_kts": TelemetryParameter(
                name="ground_speed_kts",
                value=round(ground_speed, 1) if self._gps_available else None,
                unit="kts",
                status=ParameterStatus.NORMAL if self._gps_available else ParameterStatus.UNAVAILABLE,
                timestamp=now,
                source="gps_1",
                note=None if self._gps_available else "GPS unavailable",
            ),
            "heading_deg": TelemetryParameter(
                name="heading_deg",
                value=round(self._heading_deg, 1),
                unit="deg",
                status=ParameterStatus.NORMAL,
                timestamp=now,
                source="ahrs_1",
            ),
            "pitch_deg": TelemetryParameter(
                name="pitch_deg",
                value=round(self._pitch_deg, 2),
                unit="deg",
                status=ParameterStatus.NORMAL,
                timestamp=now,
                source="ahrs_1",
            ),
            "roll_deg": TelemetryParameter(
                name="roll_deg",
                value=round(self._roll_deg, 2),
                unit="deg",
                status=ParameterStatus.NORMAL,
                timestamp=now,
                source="ahrs_1",
            ),
            "vertical_accel_g": TelemetryParameter(
                name="vertical_accel_g",
                value=round(self._vertical_accel_g, 3),
                unit="g",
                status=ParameterStatus.NORMAL,
                timestamp=now,
                source="imu_1",
            ),
            "latitude_deg": TelemetryParameter(
                name="latitude_deg",
                value=round(self._lat_deg, 5) if self._nav_available else None,
                unit="deg",
                status=ParameterStatus.NORMAL if self._nav_available else ParameterStatus.UNAVAILABLE,
                timestamp=now,
                source="gps_1",
            ),
            "longitude_deg": TelemetryParameter(
                name="longitude_deg",
                value=round(self._lon_deg, 5) if self._nav_available else None,
                unit="deg",
                status=ParameterStatus.NORMAL if self._nav_available else ParameterStatus.UNAVAILABLE,
                timestamp=now,
                source="gps_1",
            ),
            "engine_status": TelemetryParameter(
                name="engine_status",
                value="ABNORMAL" if eng_warn else "NOMINAL",
                unit="state",
                status=ParameterStatus.ABNORMAL if eng_warn else ParameterStatus.NORMAL,
                timestamp=now,
                source="eng_fadec_sim",
            ),
            "engine_temp_c": TelemetryParameter(
                name="engine_temp_c",
                value=round(self._engine_temp_c, 1),
                unit="C",
                status=(
                    ParameterStatus.ABNORMAL
                    if self._engine_temp_c > 820.0
                    else (ParameterStatus.WARNING if self._engine_temp_c > 750.0 else ParameterStatus.NORMAL)
                ),
                timestamp=now,
                source="eng_itt_1",
            ),
            "engine_rpm": TelemetryParameter(
                name="engine_rpm",
                value=round(self._engine_rpm, 0),
                unit="rpm",
                status=ParameterStatus.WARNING if self._engine_rpm < 1650.0 else ParameterStatus.NORMAL,
                timestamp=now,
                source="eng_tach_1",
            ),
            "engine_oil_pressure_psi": TelemetryParameter(
                name="engine_oil_pressure_psi",
                value=round(self._engine_oil_psi, 1),
                unit="psi",
                status=ParameterStatus.ABNORMAL if self._engine_oil_psi < 38.0 else ParameterStatus.NORMAL,
                timestamp=now,
                source="eng_oil_1",
            ),
            "engine_warning": TelemetryParameter(
                name="engine_warning",
                value=eng_warn,
                unit="bool",
                status=ParameterStatus.ABNORMAL if eng_warn else ParameterStatus.NORMAL,
                timestamp=now,
                source="eng_annunciator",
            ),
            "main_elec_status": TelemetryParameter(
                name="main_elec_status",
                value="ONLINE" if self._main_elec_online else "OFFLINE",
                unit="state",
                status=ParameterStatus.NORMAL if self._main_elec_online else ParameterStatus.ABNORMAL,
                timestamp=now,
                source="elec_main_bus",
            ),
            "backup_elec_status": TelemetryParameter(
                name="backup_elec_status",
                value="ACTIVE_ON_BATT" if not self._main_elec_online else "STANDBY_READY",
                unit="state",
                status=ParameterStatus.WARNING if not self._main_elec_online else ParameterStatus.NORMAL,
                timestamp=now,
                source="elec_batt_bus",
            ),
            "bus_voltage_v": TelemetryParameter(
                name="bus_voltage_v",
                value=round(self._bus_voltage_v, 2),
                unit="V",
                status=(
                    ParameterStatus.ABNORMAL
                    if self._bus_voltage_v < 23.5
                    else (ParameterStatus.WARNING if self._bus_voltage_v < 25.5 else ParameterStatus.NORMAL)
                ),
                timestamp=now,
                source="elec_voltmeter",
            ),
            "elec_warning": TelemetryParameter(
                name="elec_warning",
                value=elec_warn,
                unit="bool",
                status=ParameterStatus.ABNORMAL if elec_warn else ParameterStatus.NORMAL,
                timestamp=now,
                source="elec_annunciator",
            ),
            "hydraulic_pressure_psi": TelemetryParameter(
                name="hydraulic_pressure_psi",
                value=round(self._hydraulic_psi, 0),
                unit="psi",
                status=(
                    ParameterStatus.ABNORMAL
                    if self._hydraulic_psi < 1800.0
                    else (ParameterStatus.WARNING if self._hydraulic_psi < 2400.0 else ParameterStatus.NORMAL)
                ),
                timestamp=now,
                source="hyd_press_1",
            ),
            "hydraulic_status": TelemetryParameter(
                name="hydraulic_status",
                value="LOW_PRESSURE" if hyd_warn else "NOMINAL",
                unit="state",
                status=ParameterStatus.ABNORMAL if hyd_warn else ParameterStatus.NORMAL,
                timestamp=now,
                source="hyd_sys_1",
            ),
            "hydraulic_warning": TelemetryParameter(
                name="hydraulic_warning",
                value=hyd_warn,
                unit="bool",
                status=ParameterStatus.ABNORMAL if hyd_warn else ParameterStatus.NORMAL,
                timestamp=now,
                source="hyd_annunciator",
            ),
            "nav_available": TelemetryParameter(
                name="nav_available",
                value=self._nav_available,
                unit="bool",
                status=ParameterStatus.NORMAL if self._nav_available else ParameterStatus.UNAVAILABLE,
                timestamp=now,
                source="nav_unit_1",
            ),
            "gps_available": TelemetryParameter(
                name="gps_available",
                value=self._gps_available,
                unit="bool",
                status=ParameterStatus.NORMAL if self._gps_available else ParameterStatus.UNAVAILABLE,
                timestamp=now,
                source="gps_1",
            ),
            "comm_available": TelemetryParameter(
                name="comm_available",
                value=self._comm_available,
                unit="bool",
                status=ParameterStatus.NORMAL if self._comm_available else ParameterStatus.ABNORMAL,
                timestamp=now,
                source="vhf_comm_1",
            ),
            "atc_comm_status": TelemetryParameter(
                name="atc_comm_status",
                value="CONNECTED" if self._comm_available else f"LOST (last ack t={self._last_atc_ack_sec:.1f}s)",
                unit="state",
                status=ParameterStatus.NORMAL if self._comm_available else ParameterStatus.ABNORMAL,
                timestamp=now,
                source="atc_datalink_sim",
            ),
        }

        return TelemetryFrame(
            session_id=self._session_id,
            sim_time_sec=round(self._sim_time, 2),
            timestamp=now,
            simulator_backend=self.backend_name,
            aircraft_model="Research Twin-Turboprop (Illustrative)",
            flight_phase=self._flight_phase,
            parameters=params,
        )
