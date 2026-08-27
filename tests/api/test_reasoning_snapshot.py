"""Tests for GET /api/v1/reasoning/{session_id} snapshot endpoint."""
import pytest
from fastapi.testclient import TestClient

from marvis.main import app
import marvis.main as main_module
from marvis.quantum.reasoning import BranchState

client = TestClient(app)


def test_reasoning_snapshot_not_found():
    response = client.get("/api/v1/reasoning/nonexistent-session-id")
    assert response.status_code == 404
    assert response.json()["detail"] == "session not found"


def test_reasoning_snapshot_success():
    session_id = "test-session-snapshot-123"
    branch = BranchState(
        branch_id="branch-0",
        hypothesis="Test hypothesis for snapshot",
        confidence=0.85,
        stance="affirmative",
        evidence=["source-1"],
        persona_id="persona-1",
        polarity=0.5,
    )
    main_module.reasoning_sessions[session_id] = {
        "step": 2,
        "branches": [branch],
    }

    try:
        response = client.get(f"/api/v1/reasoning/{session_id}")
        assert response.status_code == 200
        data = response.json()
        assert data["session_id"] == session_id
        assert data["step"] == 2
        assert len(data["branches"]) == 1
        assert data["branches"][0]["branch_id"] == "branch-0"
        assert data["branches"][0]["hypothesis"] == "Test hypothesis for snapshot"
        assert data["branches"][0]["confidence"] == 0.85
    finally:
        main_module.reasoning_sessions.pop(session_id, None)
