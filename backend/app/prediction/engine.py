"""Predictive analysis engine using IsolationForest + trend analysis on synthetic baseline."""

from typing import Any, Dict, List
import numpy as np
from sklearn.ensemble import IsolationForest

from app.core.models import PredictionReport, TelemetryFrame


FEATURE_KEYS = [
    "engine_temp_c",
    "engine_rpm",
    "engine_oil_pressure_psi",
    "bus_voltage_v",
    "hydraulic_pressure_psi",
    "vertical_speed_fpm",
]

NOMINAL_MEANS = {
    "engine_temp_c": 620.0,
    "engine_rpm": 1900.0,
    "engine_oil_pressure_psi": 65.0,
    "bus_voltage_v": 28.0,
    "hydraulic_pressure_psi": 3000.0,
    "vertical_speed_fpm": 0.0,
}

NOMINAL_STDS = {
    "engine_temp_c": 12.0,
    "engine_rpm": 25.0,
    "engine_oil_pressure_psi": 2.0,
    "bus_voltage_v": 0.3,
    "hydraulic_pressure_psi": 40.0,
    "vertical_speed_fpm": 80.0,
}


class PredictiveAnalysisEngine:
    """Estimates anomaly likelihood and parameter trends from recent telemetry history."""

    def __init__(self, seed: int = 42) -> None:
        rng = np.random.default_rng(seed)
        # Train IsolationForest on synthetic nominal cruise baseline
        n_samples = 400
        synthetic_baseline = np.column_stack(
            [rng.normal(NOMINAL_MEANS[k], NOMINAL_STDS[k], n_samples) for k in FEATURE_KEYS]
        )
        self._model = IsolationForest(
            n_estimators=80,
            contamination=0.02,
            random_state=seed,
        )
        self._model.fit(synthetic_baseline)

    def analyze(self, history: List[TelemetryFrame]) -> PredictionReport:
        if not history:
            return PredictionReport()

        latest = history[-1]
        vec = []
        contributions: List[Dict[str, Any]] = []

        for key in FEATURE_KEYS:
            param = latest.parameters.get(key)
            val = float(param.value) if (param is not None and isinstance(param.value, (int, float))) else NOMINAL_MEANS[key]
            vec.append(val)
            z = abs(val - NOMINAL_MEANS[key]) / max(NOMINAL_STDS[key], 1e-6)
            if z > 2.5:
                contributions.append(
                    {
                        "parameter": key,
                        "current_value": round(val, 2),
                        "nominal_mean": NOMINAL_MEANS[key],
                        "z_score": round(z, 2),
                    }
                )

        contributions.sort(key=lambda c: c["z_score"], reverse=True)

        raw_score = float(self._model.decision_function(np.array([vec]))[0])
        # decision_function: positive = normal, negative = anomaly. Map to [0, 1].
        anomaly_score = float(np.clip(0.5 - raw_score * 1.8, 0.0, 1.0))
        is_anomalous = anomaly_score >= 0.58 or len(contributions) >= 2

        # Compute simple linear trends over recent window (up to 15 frames)
        window = history[-15:]
        trends: List[str] = []
        if len(window) >= 4:
            times = np.array([f.sim_time_sec for f in window], dtype=float)
            dt_span = times[-1] - times[0]
            if dt_span > 0.5:
                for key, label, threshold_rate in (
                    ("engine_temp_c", "Engine ITT", 2.0),
                    ("engine_oil_pressure_psi", "Engine Oil Pressure", -0.4),
                    ("bus_voltage_v", "Electrical Bus Voltage", -0.15),
                    ("hydraulic_pressure_psi", "Hydraulic Pressure", -15.0),
                ):
                    vals = [
                        float(f.parameters[key].value)
                        for f in window
                        if key in f.parameters and isinstance(f.parameters[key].value, (int, float))
                    ]
                    if len(vals) == len(window):
                        slope = float(np.polyfit(times - times[0], np.array(vals), 1)[0])
                        if (threshold_rate > 0 and slope > threshold_rate) or (
                            threshold_rate < 0 and slope < threshold_rate
                        ):
                            trends.append(f"{label} trending at {slope:+.2f} {latest.parameters[key].unit}/sec")

        if anomaly_score >= 0.78 and trends:
            risk_progression = "escalating"
        elif is_anomalous or trends:
            risk_progression = "elevated"
        else:
            risk_progression = "stable"

        # Confidence decreases when fewer frames are available or trends conflict
        sample_factor = min(1.0, len(window) / 10.0)
        confidence = round(0.55 + 0.35 * sample_factor - (0.1 if not contributions and is_anomalous else 0.0), 2)

        return PredictionReport(
            anomaly_score=round(anomaly_score, 3),
            is_anomalous=is_anomalous,
            risk_progression=risk_progression,
            confidence=max(0.3, min(0.95, confidence)),
            contributing_parameters=contributions[:5],
            trends=trends,
        )
