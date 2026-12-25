"""Security hardening tests for AeroNivara."""

from pathlib import Path
from fastapi.testclient import TestClient

from app.core.config import settings
from app.knowledge_base.kb import EmergencyKnowledgeBase
from app.main import app


def test_security_headers_present():
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        assert res.headers.get("x-content-type-options") == "nosniff"
        assert res.headers.get("x-frame-options") == "DENY"
        assert "strict-origin-when-cross-origin" in (res.headers.get("referrer-policy") or "")


def test_api_token_auth_on_mutating_endpoints(monkeypatch):
    monkeypatch.setattr(settings, "api_token", "test-secret-token-123")
    with TestClient(app) as client:
        # Read-only endpoints still work
        assert client.get("/health").status_code == 200
        # Mutating endpoint rejected without token
        assert client.post("/api/simulation/start").status_code == 401
        # Mutating endpoint accepted with X-API-Token
        assert client.post("/api/simulation/start", headers={"X-API-Token": "test-secret-token-123"}).status_code == 200
        # Also accepted with Authorization: Bearer
        assert (
            client.post(
                "/api/simulation/pause",
                headers={"Authorization": "Bearer test-secret-token-123"},
            ).status_code
            == 200
        )


def test_upload_magic_bytes_and_random_storage_name(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    kb = EmergencyKnowledgeBase()

    # Reject fake PDF without %PDF- signature
    try:
        kb.ingest_bytes("fake.pdf", b"NOT_A_PDF_DATA")
        assert False, "Expected ValueError for invalid PDF signature"
    except ValueError as exc:
        assert "signature" in str(exc).lower()

    # Reject binary null bytes in .txt
    try:
        kb.ingest_bytes("bad.txt", b"hello\x00world")
        assert False, "Expected ValueError for binary content"
    except ValueError as exc:
        assert "binary" in str(exc).lower()

    # Valid .txt is stored under a random UUID filename, not user-supplied name
    meta = kb.ingest_bytes("my_custom_notes.txt", b"# Test Section\nThis is a valid synthetic research note.")
    assert meta.document_name == "my_custom_notes.txt"
    stored_files = list(tmp_path.iterdir())
    assert len(stored_files) == 1
    assert stored_files[0].name != "my_custom_notes.txt"
    assert stored_files[0].suffix == ".txt"


def test_request_body_size_limit(monkeypatch):
    monkeypatch.setattr(settings, "max_json_body_bytes", 128)
    with TestClient(app) as client:
        big_payload = {"question": "A" * 500}
        res = client.post("/api/ai/ask", json=big_payload)
        assert res.status_code == 413
