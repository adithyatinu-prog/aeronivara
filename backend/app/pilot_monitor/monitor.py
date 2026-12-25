"""Simulated pilot responsiveness and workload monitoring module.

Uses sustained evidence and configurable confirmation windows.
Never claims to diagnose real pilot medical conditions or measure biometrics.
"""

from typing import Dict

from app.core.models import PilotMonitorState, PilotResponsivenessState


class PilotMonitor:
    """Monitors simulated pilot responsiveness and workload indicators."""

    def __init__(
        self,
        delay_threshold_sec: float = 3.5,
        unresponsive_delay_sec: float = 8.0,
        unresponsive_missed_window: int = 3,
        high_workload_threshold: float = 0.70,
    ) -> None:
        self.delay_threshold_sec = delay_threshold_sec
        self.unresponsive_delay_sec = unresponsive_delay_sec
        self.unresponsive_missed_window = unresponsive_missed_window
        self.high_workload_threshold = high_workload_threshold

        self._prev_missed_total: int = 0
        self._consecutive_missed: int = 0
        self._sustained_unresponsive_ticks: int = 0

    def reset(self) -> None:
        self._prev_missed_total = 0
        self._consecutive_missed = 0
        self._sustained_unresponsive_ticks = 0

    def evaluate(self, signals: Dict[str, float | int]) -> PilotMonitorState:
        delay = float(signals.get("response_delay_sec", 1.2))
        freq = float(signals.get("interaction_frequency_per_min", 12.0))
        missed_total = int(signals.get("missed_acknowledgements", 0))
        workload = float(signals.get("workload_level", 0.25))

        if missed_total > self._prev_missed_total:
            self._consecutive_missed += missed_total - self._prev_missed_total
        elif delay <= self.delay_threshold_sec and missed_total == 0:
            self._consecutive_missed = 0
        self._prev_missed_total = missed_total

        if (
            self._consecutive_missed >= self.unresponsive_missed_window
            and delay >= self.unresponsive_delay_sec
            and freq < 2.5
        ):
            self._sustained_unresponsive_ticks += 1
        else:
            self._sustained_unresponsive_ticks = 0

        # Require sustained confirmation window (>= 2 consecutive evaluation ticks)
        if self._sustained_unresponsive_ticks >= 2:
            state = PilotResponsivenessState.UNRESPONSIVE_SIMULATED
            alert_active = True
            alert_reason = (
                f"Sustained simulated non-responsiveness: {self._consecutive_missed} consecutive missed "
                f"acknowledgements, response delay {delay:.1f}s (>= {self.unresponsive_delay_sec}s), "
                f"interaction rate {freq:.1f}/min."
            )
        elif self._consecutive_missed >= 2 or (delay > self.delay_threshold_sec and workload >= self.high_workload_threshold):
            state = PilotResponsivenessState.DEGRADED
            alert_active = True
            alert_reason = (
                f"Degraded simulated responsiveness: workload={workload:.2f}, "
                f"delay={delay:.1f}s, consecutive missed={self._consecutive_missed}."
            )
        elif delay > self.delay_threshold_sec or workload >= self.high_workload_threshold:
            state = PilotResponsivenessState.DELAYED
            alert_active = True
            alert_reason = (
                f"Elevated simulated workload ({workload:.2f}) or delayed response ({delay:.1f}s)."
            )
        else:
            state = PilotResponsivenessState.NORMAL
            alert_active = False
            alert_reason = None

        return PilotMonitorState(
            response_delay_sec=round(delay, 2),
            interaction_frequency_per_min=round(freq, 2),
            missed_acknowledgements=missed_total,
            consecutive_missed=self._consecutive_missed,
            workload_level=round(min(1.0, max(0.0, workload)), 3),
            responsiveness_state=state,
            alert_active=alert_active,
            alert_reason=alert_reason,
        )
