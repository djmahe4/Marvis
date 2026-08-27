"""Singleton accessors and persistence guards used by the routers.

Why accessors instead of `from marvis.api.state import session_store`?

`tests/test_main.py::TestResearchSessionEndpoints` swaps the module-level
singletons by rebinding them on `marvis.main` (`main_module.session_store =
ResearchSessionStore(...)`). A router that captured the object at import time
would keep pointing at the original, so that patch would silently do nothing.

Every accessor therefore resolves the name at CALL time, preferring the
attribute on `marvis.main` (the historical, patchable home) and falling back
to `marvis.api.state`. `marvis.main` imports the routers, so by the time any
request is served it is fully initialised and present in `sys.modules`.
"""

from __future__ import annotations

import sys
from typing import Any

from fastapi import HTTPException

from marvis.api import state

_PERSIST_DISABLED_DETAIL = "Persistence is disabled (MARVIS_PERSIST=0)"


def resolve(name: str) -> Any:
    """Return the live value of a singleton, honouring test-time patches."""
    main_module = sys.modules.get("marvis.main")
    if main_module is not None and hasattr(main_module, name):
        return getattr(main_module, name)
    return getattr(state, name)


def get_session_store():
    return resolve("session_store")


def get_cluster_store():
    return resolve("cluster_store")


def get_wiki_store():
    return resolve("wiki_store")


def get_reasoning_store():
    return resolve("reasoning_store")


def get_task_store():
    return resolve("task_store")


def get_orchestrator():
    return resolve("orchestrator")


def get_quantum_loop():
    return resolve("quantum_loop")


def get_reasoning_sessions():
    return resolve("reasoning_sessions")


def get_wiki():
    return resolve("wiki")


def get_wiki_vault():
    return resolve("wiki_vault")


def get_temporal_system():
    return resolve("temporal_system")


def get_cve_fetcher():
    return resolve("cve_fetcher")


def get_cve_memory():
    return resolve("cve_memory")


def get_cve_extractor():
    return resolve("cve_extractor")


def get_research_aggregator():
    return resolve("research_aggregator")


def get_research_memory():
    return resolve("research_memory")


def get_site_scraper():
    return resolve("site_scraper")


def get_ws_hub():
    return resolve("ws_hub")


def get_source_list_store():
    return resolve("source_list_store")


def get_ingest_store():
    return resolve("ingest_store")


def get_study_store():
    return resolve("study_store")


def get_persona_store():
    return resolve("persona_store")


def get_circuit_store():
    return resolve("circuit_store")


def _require_session_store():
    """Return the session store, or 503 when persistence is switched off."""
    store = get_session_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store


def _require_cluster_store():
    """Return the cluster store, or 503 when persistence is switched off."""
    store = get_cluster_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store


def _require_source_list_store():
    """Return the source-list store, or 503 when persistence is switched off."""
    store = get_source_list_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store


def _require_ingest_store():
    """Return the ingest store, or 503 when persistence is switched off."""
    store = get_ingest_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store


def _require_study_store():
    """Return the study store, or 503 when persistence is switched off."""
    store = get_study_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store


def _require_persona_store():
    """Return the persona store, or 503 when persistence is switched off."""
    store = get_persona_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store


def _require_circuit_store():
    """Return the circuit store, or 503 when persistence is switched off."""
    store = get_circuit_store()
    if store is None:
        raise HTTPException(status_code=503, detail=_PERSIST_DISABLED_DETAIL)
    return store
