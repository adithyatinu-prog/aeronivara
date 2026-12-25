"""Aircraft telemetry processor: history buffering, missing data, and sensor conflict checks."""

from collections import deque
from dataclasses import dataclass
from typing import Deque, Dict, List, Optional

from app.core.models import ParameterStatus, TelemetryFrame


@dataclass
class TelemetryDiagnostics:
    missing_parameters: List[str]
    conflicting_signals: List[str]
    rates_of_change: Dict[str, float]


class TelemetryProcessor:
    """Processes incoming TelemetryFrames, maintains rolling history, and checks data quality."""

    def __init__(self, max_history: int = 120) -> None:
        self._history: Deque[TelemetryFrame] = deque(maxlen=max_history)

    def reset(self) -> None:
        self._history.clear()

    def process(self, frame: TelemetryFrame) -> TelemetryDiagnostics:
        self._history.append(frame)

        missing: List[str] = []
        for name, param in frame.parameters.items():
            if param.value is None or param.status == ParameterStatus.UNAVAILABLE:
                missing.append(name)

        conflicts: List[str] = []
        ias1 = frame.parameters.get("airspeed_kts")
        ias2 = frame.parameters.get("airspeed_backup_kts")
        if (
            ias1 is not None
            and ias2 is not None
            and isinstance(ias1.value, (int, float))
            and isinstance(ias2.value, (int, float))
        ):
            diff = abs(float(ias1.value) - float(ias2.value))
            if diff > 15.0:
                conflicts.append(
                    f"Airspeed sensor disagreement: pitot_adc_1={ias1.value} kts vs "
                    f"pitot_adc_2={ias2.value} kts (delta={diff:.1f} kts)"
                )

        rates: Dict[str, float] = {}
        if len(self._history) >= 2:
            prev = self._history[-2]
            dt = frame.sim_time_sec - prev.sim_time_sec
            if dt > 0:
                for key in ("engine_temp_c", "engine_oil_pressure_psi", "bus_voltage_v", "hydraulic_pressure_psi", "altitude_ft"):
                    cur_p = frame.parameters.get(key)
                    prev_p = prev.parameters.get(key)
                    if (
                        cur_p is not None
                        and prev_p is not None
                        and isinstance(cur_p.value, (int, float))
                        and isinstance(prev_p.value, (int, float))
                    ):
                        rates[key] = round((float(cur_p.value) - float(prev_p.value)) / dt, 3)

        return TelemetryDiagnostics(
            missing_parameters=missing,
            conflicting_signals=conflicts,
            rates_of_change=rates,
        )

    def get_history(self, limit: Optional[int] = None) -> List[TelemetryFrame]:
        items = list(self._history)
        if limit is not None and limit > 0:
            return items[-limit:]
        return items
