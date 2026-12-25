"""FastAPI REST API and WebSocket integration tests."""

from fastapi.testclient import TestClient
from app.main import app


def test_rest_lifecycle_and_websocket():
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        scenarios = client.get("/api/scenarios")
        assert scenarios.status_code == 200
        assert len(scenarios.json()["scenarios"]) >= 9

        reset_res = client.post("/api/simulation/reset", json={"scenario_id": "engine_abnormality", "seed": 42})
        assert reset_res.status_code == 200
        session_id = reset_res.json()["status"]["session_id"]

        assert client.post("/api/simulation/start").status_code == 200
        assert client.post("/api/simulation/pause").status_code == 200
        assert client.post("/api/simulation/resume").status_code == 200
        assert client.post("/api/simulation/inject-fault", json={"fault_type": "comm_loss"}).status_code == 200

        ai_res = client.post("/api/ai/ask", json={"question": "What is happening with the aircraft?"})
        assert ai_res.status_code == 200
        assert "answer" in ai_res.json()

        kb_res = client.get("/api/knowledge-base/search?q=electrical")
        assert kb_res.status_code == 200
        assert len(kb_res.json()) >= 1

        exp_json = client.get(f"/api/sessions/{session_id}/export?fmt=json")
        assert exp_json.status_code == 200
        exp_csv = client.get(f"/api/sessions/{session_id}/export?fmt=csv")
        assert exp_csv.status_code == 200

        with client.websocket_connect("/ws/telemetry") as ws:
            packet = ws.receive_json()
            assert "telemetry" in packet
            assert "correlation" in packet
