"""Evaluation runner measuring real detection delay, false alarms, and missed faults."""

from typing import Any, Dict, List, Set

from app.correlation.engine import MultiFaultCorrelationEngine
from app.detection.detector import AbnormalConditionDetector
from app.pilot_monitor.monitor import PilotMonitor
from app.simulation.base import SCENARIOS, ScenarioDefinition
from app.simulation.deterministic_sim import DeterministicFlightSimulator
from app.telemetry.processor import TelemetryProcessor


# Maps scenario scheduled fault_type -> expected detector fault code
EXPECTED_FAULT_CODE: Dict[str, str] = {
    "engine_overtemp": "ENG_OVERTEMP",
    "electrical_bus_drop": "ELEC_BUS_DROP",
    "hydraulic_pressure_loss": "HYD_LOW_PRESSURE",
    "comm_loss": "COMM_LOSS",
    "nav_sensor_loss": "NAV_SENSOR_UNAVAILABLE",
    "airspeed_sensor_conflict": "SENSOR_IAS_CONFLICT",
    "pilot_unresponsive": "PILOT_UNRESPONSIVE_SIM",
    "pilot_high_workload": "PILOT_HIGH_WORKLOAD",
}


def evaluate_scenario(
    scenario: ScenarioDefinition,
    seed: int = 42,
    duration_sec: float = 30.0,
    dt_sec: float = 0.5,
) -> Dict[str, Any]:
    """Run a single scenario deterministically and measure detection performance."""
    sim = DeterministicFlightSimulator()
    processor = TelemetryProcessor(max_history=120)
    pilot_monitor = PilotMonitor()
    detector = AbnormalConditionDetector()
    correlator = MultiFaultCorrelationEngine()

    sim.reset(f"eval_{scenario.scenario_id}", scenario, seed)

    expected_times: Dict[str, float] = {}
    for sf in scenario.scheduled_faults:
        code = EXPECTED_FAULT_CODE.get(sf.fault_type)
        if code:
            expected_times[code] = sf.trigger_at_sec

    first_detected_at: Dict[str, float] = {}
    steps = int(duration_sec / dt_sec)

    for _ in range(steps):
        frame = sim.step(dt_sec)
        diag = processor.process(frame)
        pilot_state = pilot_monitor.evaluate(sim.get_pilot_signals())
        faults = detector.detect(frame, diag, pilot_state)
        correlator.correlate(faults, diag)

        for f in faults:
            if f.code not in first_detected_at:
                first_detected_at[f.code] = frame.sim_time_sec

    expected_codes: Set[str] = set(expected_times.keys())
    detected_codes: Set[str] = set(first_detected_at.keys())

    # Note: pilot_high_workload is an expected secondary effect of multiple faults,
    # so only count unexpected subsystem faults as false alarms unless normal_flight.
    missed = sorted(expected_codes - detected_codes)
    if scenario.scenario_id == "normal_flight":
        false_alarms = sorted(detected_codes)
    else:
        false_alarms = sorted(
            c for c in (detected_codes - expected_codes) if c != "PILOT_HIGH_WORKLOAD"
        )

    delays: Dict[str, float] = {}
    for code, trig_t in expected_times.items():
        if code in first_detected_at:
            delays[code] = round(max(0.0, first_detected_at[code] - trig_t), 2)

    avg_delay = round(sum(delays.values()) / len(delays), 2) if delays else 0.0

    return {
        "scenario_id": scenario.scenario_id,
        "scenario_name": scenario.name,
        "expected_faults": sorted(expected_codes),
        "detected_faults": sorted(detected_codes),
        "detection_delays_sec": delays,
        "avg_detection_delay_sec": avg_delay,
        "false_alarms": false_alarms,
        "missed_faults": missed,
        "passed": len(missed) == 0 and len(false_alarms) == 0,
    }


def run_full_evaluation(seed: int = 42, duration_sec: float = 30.0) -> Dict[str, Any]:
    """Run evaluation across all built-in scenarios and summarize measured metrics."""
    results = [evaluate_scenario(s, seed=seed, duration_sec=duration_sec) for s in SCENARIOS.values()]
    all_delays = [d for r in results for d in r["detection_delays_sec"].values()]
    total_false = sum(len(r["false_alarms"]) for r in results)
    total_missed = sum(len(r["missed_faults"]) for r in results)
    passed_count = sum(1 for r in results if r["passed"])

    return {
        "seed": seed,
        "duration_sec": duration_sec,
        "total_scenarios": len(results),
        "passed_scenarios": passed_count,
        "mean_detection_delay_sec": round(sum(all_delays) / len(all_delays), 2) if all_delays else 0.0,
        "max_detection_delay_sec": round(max(all_delays), 2) if all_delays else 0.0,
        "total_false_alarms": total_false,
        "total_missed_faults": total_missed,
        "note": (
            "Measured from deterministic internal simulation runs. "
            "Reflects rule-based prototype behavior, not real-aircraft certification metrics."
        ),
        "scenarios": results,
    }
