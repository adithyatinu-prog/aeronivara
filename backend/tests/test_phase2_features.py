"""Tests for AeroNivara Phase 2 backend features:
- Replay snapshots
- Custom Scenario Builder (create/validate/run/delete)
- Interactive dependency graph API
- Alert prioritisation & grouping (never hiding an active fault)
- Evaluation runner (detection delay, false alarms, missed faults)
- After-action PDF report export
"""

from fastapi.testclient import TestClient
from app.main import app


def test_custom_scenario_builder_and_validation():
    with TestClient(app) as client:
        payload = {
            "scenario_id": "custom_test_dual",
            "name": "Custom Dual Fault Test",
            "description": "Tests custom scenario creation and severity override.",
            "initial_altitude_ft": 10000.0,
            "initial_airspeed_kts": 170.0,
            "initial_heading_deg": 180.0,
            "scheduled_faults": [
                {"fault_type": "comm_loss", "trigger_at_sec": 0.0, "severity_override": "high"},
                {"fault_type": "hydraulic_pressure_loss", "trigger_at_sec": 0.0, "severity_override": "critical"},
            ],
        }
        res = client.post("/api/scenarios/custom", json=payload)
        assert res.status_code == 200
        assert res.json()["scenario_id"] == "custom_test_dual"

        # Invalid fault type rejected
        bad = dict(payload, scenario_id="custom_bad_fault", scheduled_faults=[{"fault_type": "warp_core", "trigger_at_sec": 1.0}])
        assert client.post("/api/scenarios/custom", json=bad).status_code == 400

        # Cannot overwrite built-in scenario
        builtin = dict(payload, scenario_id="normal_flight")
        assert client.post("/api/scenarios/custom", json=builtin).status_code == 400

        # Reset into custom scenario works
        reset = client.post("/api/simulation/reset", json={"scenario_id": "custom_test_dual", "seed": 11})
        assert reset.status_code == 200
        assert reset.json()["status"]["scenario_id"] == "custom_test_dual"

        assert client.delete("/api/scenarios/custom/custom_test_dual").status_code == 200
        assert client.delete("/api/scenarios/custom/custom_test_dual").status_code == 404


def test_dependency_graph_endpoint():
    with TestClient(app) as client:
        res = client.get("/api/correlation/graph")
        assert res.status_code == 200
        data = res.json()
        assert len(data["nodes"]) >= 5
        assert any(
            e["source_code"] == "ELEC_BUS_DROP" and e["target_code"] == "NAV_SENSOR_UNAVAILABLE"
            for e in data["edges"]
        )


def test_alert_grouping_never_hides_active_faults():
    with TestClient(app) as client:
        client.post("/api/simulation/reset", json={"scenario_id": "normal_flight", "seed": 42})
        client.post("/api/simulation/inject-fault", json={"fault_type": "electrical_bus_drop"})
        client.post("/api/simulation/inject-fault", json={"fault_type": "nav_sensor_loss"})
        res = client.post("/api/simulation/inject-fault", json={"fault_type": "comm_loss"})
        assert res.status_code == 200

        corr = res.json()["correlation"]
        active_codes = {f["code"] for f in corr["active_faults"]}
        grouped_codes = {f["code"] for g in corr["alert_groups"] for f in g["faults"]}
        assert active_codes == grouped_codes
        assert len(corr["alert_groups"]) >= 1
        assert corr["alert_groups"][0]["priority_rank"] == 1


def test_evaluation_runner_metrics():
    with TestClient(app) as client:
        res = client.get("/api/evaluation/run?seed=42&duration_sec=30")
        assert res.status_code == 200
        data = res.json()
        assert data["total_scenarios"] == 9
        assert data["total_missed_faults"] == 0
        assert data["total_false_alarms"] == 0
        assert data["passed_scenarios"] == 9
        assert data["mean_detection_delay_sec"] >= 0.0


def test_replay_snapshots_and_pdf_export():
    with TestClient(app) as client:
        reset = client.post("/api/simulation/reset", json={"scenario_id": "engine_abnormality", "seed": 42})
        sid = reset.json()["status"]["session_id"]

        snap_res = client.get(f"/api/sessions/{sid}/snapshots")
        assert snap_res.status_code == 200
        assert "snapshots" in snap_res.json()
        assert "timeline" in snap_res.json()

        pdf_res = client.get(f"/api/sessions/{sid}/export?fmt=pdf")
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"].startswith("application/pdf")
        assert pdf_res.content.startswith(b"%PDF-1.4")
        assert b"AERONIVARA - AFTER-ACTION SIMULATION REPORT" in pdf_res.content
