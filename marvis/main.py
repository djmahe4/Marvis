"""FastAPI app for Phase 1 Marvis orchestration and reasoning APIs.

Thin composition root: builds the app, wires CORS and routers, and
re-exports every singleton/name from `marvis.api.state` (plus a few others)
so `from marvis.main import X` keeps working for existing callers and tests
exactly as it did before the router split.
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import logging
from logging.handlers import RotatingFileHandler

# Configure logger to output both to Console and to marvis.log on disk
log_formatter = logging.Formatter("%(asctime)s - %(levelname)s - %(message)s")

# Rotating file handler (5 MB max size, keeps last 3 backup files)
file_handler = RotatingFileHandler("marvis.log", maxBytes=5_000_000, backupCount=3)
file_handler.setFormatter(log_formatter)
file_handler.setLevel(logging.INFO)

logger = logging.getLogger("marvis")
logger.setLevel(logging.INFO)
logger.addHandler(file_handler)

# --- Re-exports for back-compat -------------------------------------------
# tests/test_main.py imports `app, wiki, temporal_system, orchestrator` from
# `marvis.main` and patches `marvis.main.orchestrator.genai_client.generate_content`
# (an attribute patch on the shared object -- fine). It also reassigns
# `marvis.main.session_store` / `.cluster_store` directly, which is why
# `marvis.api.deps` and the session/cluster routers resolve those two names
# through this module (not through `marvis.api.state`) at call time.
from marvis.agents.orchestration import AgentDefinition, AgentRegistry, TaskOrchestrator
from marvis.agents.task_store import TaskStore
from marvis.knowledge.research import DEFAULT_SOURCE_LISTS
from marvis.knowledge.sessions import ClusterStore, ResearchSessionStore
from marvis.knowledge.state_store import TemporalStore, WikiStore
from marvis.quantum.reasoning import circuit_to_reasoning_config
from marvis.quantum.reasoning_store import ReasoningStore

from marvis.api.state import (
    DATA_DIR,
    DB_PATH,
    PERSIST_ENABLED,
    RESEARCH_ANALYSIS_ANGLES,
    _build_orchestrator,
    _restore_persisted_state,
    _seed_default_wiki,
    circuit_store,
    cluster_store,
    cve_extractor,
    cve_fetcher,
    cve_memory,
    ingest_store,
    orchestrator,
    persona_store,
    quantum_loop,
    reasoning_sessions,
    reasoning_store,
    research_aggregator,
    research_memory,
    session_store,
    site_scraper,
    source_list_store,
    study_store,
    task_store,
    temporal_store,
    temporal_system,
    wiki,
    wiki_store,
    ws_hub,
)
from marvis.api.ws import handle_status_change
from marvis.api.deps import _require_cluster_store, _require_session_store

from marvis.api.routers import (
    circuits,
    cve,
    genai,
    ingest,
    personas,
    reasoning,
    research,
    sessions,
    source_lists,
    study,
    tasks,
    wiki as wiki_router,
)

app = FastAPI(title="Marvis", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(reasoning.router)
app.include_router(circuits.router)
app.include_router(tasks.router)
app.include_router(wiki_router.router)
app.include_router(cve.router)
app.include_router(research.router)
app.include_router(sessions.router)
app.include_router(source_lists.router)
app.include_router(ingest.router)
app.include_router(study.router)
app.include_router(personas.router)
app.include_router(genai.router)


@app.on_event("startup")
async def _kick_restored_task_scheduling() -> None:
    """Requeued (previously QUEUED) tasks are sitting in orchestrator._queue
    after restore(), but restore() deliberately never calls _schedule() --
    there's no running event loop at module-import time, and _schedule()
    flips status to RUNNING before checking for one, which would leave them
    permanently stuck. Once FastAPI's startup event fires, a loop exists, so
    it's safe to schedule here. Guarded on PERSIST_ENABLED so this is a
    no-op (empty queue) when persistence is off, including under
    TestClient(app) in tests, which would otherwise dispatch real LLM calls
    for any leftover queued rows."""
    if PERSIST_ENABLED:
        orchestrator._schedule()


@app.get("/health")
def health() -> dict[str, str]:
    """Simple health probe endpoint."""
    return {"status": "ok"}

import os
from fastapi import APIRouter

router = APIRouter()

@router.get("/api/v1/logs")
def get_historical_logs(limit: int = 50) -> list[str]:
    """Read the last N log lines from persistent marvis.log on disk."""
    log_file = "marvis.log"
    if not os.path.exists(log_file):
        return ["Log file initialized. No logs recorded yet."]
    
    try:
        with open(log_file, "r", encoding="utf-8") as f:
            lines = f.readlines()
            # Return last N lines trimmed
            return [line.strip() for line in lines[-limit:]]
    except Exception as e:
        return [f"Failed to read logs: {e}"]
