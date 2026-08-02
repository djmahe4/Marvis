# tests/test_ingest_dispatch_analyze.py
"""Regression test for the ingest-page "analyze" dispatch action getting
stuck forever showing status RUNNING in the Agent Orchestrator view.

Root cause: `dispatch_ingest_item` (marvis/api/routers/ingest.py) was a
plain synchronous `def` route. FastAPI runs sync path operations in a
worker thread with no running asyncio event loop, so
`TaskOrchestrator._schedule()` -- called synchronously from
`orchestrator.submit()` -- would call `asyncio.get_running_loop()`, get a
`RuntimeError`, and silently swallow it (see orchestration.py's "no running
event loop (e.g. synchronous tests)" branch, which is intentionally used by
the *actual* synchronous unit tests in test_orchestration.py). By the time
that exception fires, `task.status` has already been flipped to RUNNING,
so the task is orphaned forever with nothing executing it.

Every other route that calls `orchestrator.submit()`
(POST /api/v1/tasks, POST /api/v1/research/analyze,
POST /api/v1/circuits/{id}/run) is `async def`, which runs on the real
event loop and lets `_schedule()` actually launch the background task.

Note: `starlette.testclient.TestClient` only reuses a single persistent
event loop ("portal") across calls when used as a context manager
(`with TestClient(app) as client:`); a bare `TestClient(app)` spins up and
tears down a fresh portal per call, which would cancel our fire-and-forget
background task before it can run -- an artifact of the test client, not
of the real long-lived event loop a production `uvicorn` process uses.
This test therefore uses the context-manager form.
"""

import asyncio
import inspect
import os
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from marvis.main import app
from marvis.api.routers.ingest import dispatch_ingest_item


def test_dispatch_ingest_item_route_is_async() -> None:
    """Guards against silently reintroducing the sync-route regression."""
    assert inspect.iscoroutinefunction(dispatch_ingest_item)


class TestIngestAnalyzeDispatchExecutes(unittest.IsolatedAsyncioTestCase):
    """End-to-end: dispatching 'analyze' must actually run the task to
    completion (or a recorded error), never leave it permanently RUNNING."""

    @patch("google.genai.Client")
    async def test_analyze_dispatch_completes_instead_of_hanging_at_running(
        self, mock_genai_client
    ) -> None:
        import shutil
        import tempfile

        import marvis.main as main_module
        from marvis.agents.orchestration import TaskStatus
        from marvis.genai_client import GenAIClient
        from marvis.knowledge.ingest_store import IngestStore

        mock_instance = MagicMock()
        mock_instance.models.generate_content.return_value = MagicMock(text="analysis result")
        mock_genai_client.return_value = mock_instance

        db_path = "tests/test_ingest_dispatch_analyze.db"
        data_dir = tempfile.mkdtemp(prefix="marvis-ingest-analyze-test-")
        original_ingest_store = main_module.ingest_store
        original_orchestrator_genai_client = main_module.orchestrator.genai_client
        main_module.ingest_store = IngestStore(db_path=db_path, data_dir=data_dir)
        main_module.orchestrator.genai_client = GenAIClient(primary_key="TEST_KEY", rpm=10)
        try:
            # Context-manager form: keeps one persistent portal/event loop
            # alive across both calls, so the fire-and-forget background
            # task scheduled by the dispatch call isn't torn down before it
            # can run (see module docstring).
            with TestClient(app) as client:
                create_resp = client.post(
                    "/api/v1/ingest",
                    data={"kind": "url", "url": "https://arxiv.org/html/2402.06664"},
                )
                self.assertEqual(create_resp.status_code, 200)
                ingest_id = create_resp.json()["ingest_id"]

                dispatch_resp = client.post(
                    f"/api/v1/ingest/{ingest_id}/dispatch", json={"action": "analyze"}
                )
                self.assertEqual(dispatch_resp.status_code, 200)
                task_id = dispatch_resp.json()["task_id"]

                # Give the background task a chance to run -- with the route
                # correctly async, _schedule() found a real event loop and
                # actually scheduled it. Poll rather than a single fixed
                # sleep to avoid flaking under slower CI/logging I/O.
                task = main_module.orchestrator.get(task_id)
                for _ in range(20):
                    if task.status != TaskStatus.RUNNING:
                        break
                    await asyncio.sleep(0.1)
                    task = main_module.orchestrator.get(task_id)

                self.assertEqual(
                    task.status,
                    TaskStatus.COMPLETED,
                    "task never progressed past RUNNING -- the orphaned-task regression is back",
                )
        finally:
            main_module.ingest_store = original_ingest_store
            main_module.orchestrator.genai_client = original_orchestrator_genai_client
            if os.path.exists(db_path):
                os.remove(db_path)
            shutil.rmtree(data_dir, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
