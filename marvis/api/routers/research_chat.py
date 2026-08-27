"""Chat-first research workspace: multi-turn session chat, a standalone
one-shot Google-dorking + search-grounded pass, and saving chat turns into
the (now durable) Wiki Vault as a research entry."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from marvis.api import deps
from marvis.api.schemas import (
    ResearchChatRequest,
    ResearchDorkRequest,
    SaveResearchEntryRequest,
)
from marvis.knowledge.grounded_search import condense_history, run_dork_search

router = APIRouter()

# Turns kept verbatim in the model's context; anything older is folded into
# one PQDC-compressed + LLM-summarized turn by condense_history rather than
# just dropped, so long-running threads stay coherent without the prompt
# growing unbounded.
_CHAT_HISTORY_LIMIT = 12


def _build_history(store, genai_client, session_id: str, exclude_last: bool) -> list[dict[str, str]]:
    turns = store.list_turns(session_id)
    if exclude_last:
        turns = turns[:-1]
    plain = [{"role": t["role"], "content": t["content"]} for t in turns]
    return condense_history(genai_client, plain, keep_recent=_CHAT_HISTORY_LIMIT)


def _reasoning_to_dork_params(reasoning_config: dict[str, Any] | None) -> tuple[float, int]:
    """Map the circuit's reasoning_config onto sampling temperature / dork
    count, the same knobs research.py already reads out of it (branches,
    entanglement_strength) at routers/research.py:139-141."""
    branches = (reasoning_config or {}).get("branches", 3)
    entanglement = (reasoning_config or {}).get("entanglement_strength", 0.1)
    temperature = max(0.2, min(1.0, 0.4 + entanglement * 0.6))
    count = max(3, min(8, int(branches) + 2))
    return temperature, count


def _run_grounded_or_503(fn, *args, **kwargs) -> dict[str, Any]:
    try:
        return fn(*args, **kwargs)
    except ValueError as e:
        # RateLimiter.check_and_wait raises ValueError when RPD is exhausted
        # (genai_client.py) -- surface it as a clean 429, not a 500.
        raise HTTPException(status_code=429, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"grounded search failed: {e}")


@router.get("/api/v1/research/sessions/{session_id}/chat")
def get_chat_turns(session_id: str) -> list[dict[str, Any]]:
    store = deps._require_session_store()
    if store.load_session(session_id) is None:
        raise HTTPException(status_code=404, detail="session not found")
    return store.list_turns(session_id)


@router.post("/api/v1/research/sessions/{session_id}/chat")
def post_chat_turn(session_id: str, request: ResearchChatRequest) -> dict[str, Any]:
    store = deps._require_session_store()
    session = store.load_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")

    store.append_turn(session_id, "user", request.message)

    reasoning_config = request.reasoning_config or session.get("reasoning_config")
    genai_client = deps.get_orchestrator().genai_client

    if request.use_search:
        temperature, count = _reasoning_to_dork_params(reasoning_config)
        history = _build_history(store, genai_client, session_id, exclude_last=True)
        gathered_sources: list[str] = []
        for step in (session.get("step_results") or {}).values():
            for urls in (step.get("groups") or {}).values():
                gathered_sources.extend(urls)

        result = _run_grounded_or_503(
            run_dork_search,
            genai_client,
            request.message,
            sources=gathered_sources[:20],
            count=count,
            history=history,
            temperature=temperature,
        )
        answer = result["answer"]
        meta = {k: v for k, v in result.items() if k != "answer"}
    else:
        prior_turns = _build_history(store, genai_client, session_id, exclude_last=False)
        contents = "\n\n".join(f"{t['role']}: {t['content']}" for t in prior_turns)
        try:
            response = genai_client.generate_content("gemini-3.1-flash-lite", contents)
            answer = getattr(response, "text", None) or ""
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"chat generation failed: {e}")
        meta = None

    return store.append_turn(session_id, "assistant", answer, meta)


@router.post("/api/v1/research/dork")
def dork_search(request: ResearchDorkRequest) -> dict[str, Any]:
    genai_client = deps.get_orchestrator().genai_client
    return _run_grounded_or_503(
        run_dork_search,
        genai_client,
        request.topic,
        sources=request.sources,
        count=request.count,
    )


@router.post("/api/v1/research/sessions/{session_id}/save-entry")
def save_research_entry(session_id: str, request: SaveResearchEntryRequest) -> dict[str, Any]:
    store = deps._require_session_store()
    session = store.load_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")

    if request.content:
        body = request.content
    else:
        all_turns = store.list_turns(session_id)
        selected = (
            [t for t in all_turns if t["turn_id"] in set(request.turn_ids)]
            if request.turn_ids
            else all_turns
        )
        body = "\n\n".join(
            f"**{t['role'].capitalize()}** ({t['created_at']}):\n\n{t['content']}"
            for t in selected
        )

    sources: set[str] = set()
    dork_queries: list[str] = []
    for t in store.list_turns(session_id):
        meta = t.get("meta") or {}
        for c in meta.get("citations", []) or []:
            if c.get("uri"):
                sources.add(c["uri"])
        dork_queries.extend(meta.get("dork_queries", []) or [])

    reasoning_config = session.get("reasoning_config") or {}
    chaos = {
        "branches": reasoning_config.get("branches"),
        "entanglement_strength": reasoning_config.get("entanglement_strength"),
    }

    vault = deps.get_wiki_vault()
    content = vault.compose_content(
        f"# {request.title}\n\n{body}",
        {
            "title": request.title,
            "tags": request.tags,
            "sources": sorted(sources),
            "session_id": session_id,
            "chaos": chaos,
            "dork_queries": sorted(set(dork_queries)),
            "created": datetime.now(timezone.utc).isoformat(),
        },
    )
    doc = vault.save_document(request.folder, request.title, content)
    return doc.__dict__
