"""Research aggregation, agentic analysis, and site-scraping routes."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException

import marvis.main as main_module
from marvis.api import deps
from marvis.api.schemas import ResearchAggregateRequest, ResearchAnalyzeRequest, ScrapeSiteRequest
from marvis.api.state import (
    orchestrator,
    quantum_loop,
    reasoning_sessions,
    research_aggregator,
    research_memory,
    site_scraper,
    ws_hub,
)
from marvis.knowledge.research import DEFAULT_SOURCE_LISTS
from marvis.quantum.circuit_runner import run_circuit
from marvis.quantum.reasoning import circuit_to_reasoning_config

router = APIRouter()

RESEARCH_ANALYSIS_ANGLES = [
    "Thematic synthesis of key topics across sources",
    "Cross-source correlation and notable overlaps",
    "Emerging or contrarian signals worth flagging",
]


@router.post("/api/v1/research/aggregate")
def aggregate_research(request: ResearchAggregateRequest) -> dict[str, Any]:
    """Fetch source-list URLs, extract/resolve-feeds/dedupe/group referenced links
    by domain, correlate domains across lists, and optionally persist the unique
    set into the searchable index. Pass `use_default: true` to run the curated
    pipeline over the built-in cybersecurity blog/RSS source lists."""
    list_ids_map: dict[str, list[str]] = {}
    if request.list_ids:
        source_list_store = main_module.source_list_store
        if source_list_store is None:
            raise HTTPException(status_code=503, detail="Persistence is disabled (MARVIS_PERSIST=0)")
        list_ids_map = source_list_store.as_source_map(request.list_ids)

    if request.use_default:
        if request.source_label:
            if request.source_label not in DEFAULT_SOURCE_LISTS:
                raise HTTPException(status_code=400, detail=f"Unknown source_label: {request.source_label}")
            source_list_label = request.source_label
            try:
                result = research_aggregator.aggregate(
                    {request.source_label: DEFAULT_SOURCE_LISTS[request.source_label]},
                    request.filter_domain,
                )
            except Exception as e:
                raise HTTPException(status_code=500, detail=str(e))
        else:
            source_list_label = "default_pipeline"
            try:
                result = research_aggregator.run_default_pipeline(request.filter_domain)
            except Exception as e:
                raise HTTPException(status_code=500, detail=str(e))
    elif request.list_urls:
        source_list_label = ", ".join(request.list_urls)
        try:
            result = research_aggregator.aggregate(request.list_urls, request.filter_domain)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
    elif list_ids_map:
        # list_ids-only invocation: no use_default/list_urls given, resolved
        # source lists supply the sources; the merge block below is then a
        # no-op additive pass over the same result.
        source_list_label = ", ".join(list_ids_map.keys())
        try:
            result = research_aggregator.aggregate(list_ids_map, request.filter_domain)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
        list_ids_map = {}
    else:
        raise HTTPException(status_code=400, detail="list_urls is required")

    if list_ids_map:
        try:
            extra_result = research_aggregator.aggregate(list_ids_map, request.filter_domain)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
        for domain, urls in extra_result.get("groups", {}).items():
            existing_urls = result["groups"].setdefault(domain, [])
            existing_urls.extend(u for u in urls if u not in existing_urls)
        for domain, related in extra_result.get("correlated_domains", {}).items():
            existing_related = result.setdefault("correlated_domains", {}).setdefault(domain, [])
            existing_related.extend(r for r in related if r not in existing_related)
        result.setdefault("per_list", {}).update(extra_result.get("per_list", {}))
        result.setdefault("feed_entries", {}).update(extra_result.get("feed_entries", {}))
        result["total"] = result.get("total", 0) + extra_result.get("total", 0)
        result["unique"] = sum(len(urls) for urls in result["groups"].values())

    if request.persist:
        for domain, urls in result["groups"].items():
            keywords = [domain] + result["correlated_domains"].get(domain, [])
            for url in urls:
                research_memory.save_source(url, domain, source_list_label, keywords=keywords)

    session_store = main_module.session_store
    if request.session_id and request.use_default and request.source_label and session_store is not None:
        existing = session_store.load_session(request.session_id)
        if existing is not None:
            next_index = len(existing["step_order"]) if request.source_label not in existing["step_order"] else existing["step_order"].index(request.source_label)
            session_store.save_step(request.session_id, request.source_label, next_index, result)

    return result


@router.get("/api/v1/research/default-sources")
def get_default_research_sources() -> dict[str, list[str]]:
    """List the curated default source lists used by the built-in research pipeline."""
    return DEFAULT_SOURCE_LISTS


@router.get("/api/v1/research/sources")
def search_research_sources(query: str = "") -> list[dict[str, Any]]:
    """Search previously persisted research sources by URL, domain, or keyword."""
    return research_memory.search_sources(query)


@router.get("/api/v1/research/index")
def get_research_index() -> dict[str, Any]:
    """A merged, browsable view of every source list (curated defaults plus
    user-owned) and the persisted sources gathered from them so far -- backs
    the Sources drawer's 'GitHub lists / indexed blogs & sites' browser.
    Read-only over existing stores; nothing new is fetched here."""
    source_list_store = deps.resolve("source_list_store")
    user_lists = source_list_store.list_lists() if source_list_store is not None else []

    default_lists = [
        {"list_id": None, "name": label, "entries": [{"url": u} for u in urls], "is_seed": True}
        for label, urls in DEFAULT_SOURCE_LISTS.items()
    ]

    persisted = research_memory.search_sources("")
    domain_counts: dict[str, int] = {}
    for source in persisted:
        domain = source.get("domain")
        if domain:
            domain_counts[domain] = domain_counts.get(domain, 0) + 1

    return {
        "default_lists": default_lists,
        "user_lists": user_lists,
        "domain_counts": domain_counts,
        "total_sources": len(persisted),
    }


@router.post("/api/v1/research/analyze")
async def analyze_research(request: ResearchAnalyzeRequest) -> dict[str, Any]:
    """On-command agentic analysis: seed the quantum reasoning loop from a
    (optionally circuit-derived) reasoning config, then hand the synthesis
    off to the Research Scout agent via the task orchestrator. Progress
    streams over the existing /ws/agents WebSocket."""
    if not request.urls and not request.topic:
        raise HTTPException(status_code=400, detail="Provide at least one url or a topic")

    config = request.reasoning_config or {}
    branch_count = config.get("branches", 3)
    entanglement_strength = config.get("entanglement_strength", 0.1)

    circuit_store = deps.resolve("circuit_store")
    if not request.reasoning_config and circuit_store is not None:
        default_circuits = circuit_store.list_circuits()
        default_c = next((c for c in default_circuits if c.get("name") == "Default Research Pipeline"), None)
        if default_c is None and default_circuits:
            default_c = default_circuits[0]

        if default_c:
            from marvis.api.routers.circuits import _compiled_from_stored
            compiled = _compiled_from_stored(default_c)
            return await run_circuit(
                compiled=compiled,
                prompt=request.topic or "Synthesize the following research sources",
                urls=request.urls,
                quantum_loop=quantum_loop,
                orchestrator=orchestrator,
                persona_store=deps.resolve("persona_store"),
                ws_hub=ws_hub,
                reasoning_sessions=reasoning_sessions,
            )
    import asyncio

    session_id = str(uuid4())
    prompt = request.topic or "Synthesize the following research sources"
    candidate_paths = RESEARCH_ANALYSIS_ANGLES[:branch_count]
    branches = quantum_loop.superposition(prompt, candidate_paths)
    reasoning_sessions[session_id] = {"step": 1, "branches": branches, "status": "running"}
    reasoning_store = deps.get_reasoning_store()
    if reasoning_store is not None:
        reasoning_store.save_session(session_id, 1, branches)

    # Column 0: Superposition gate
    await ws_hub.broadcast({
        "type": "circuit_superposition",
        "session_id": session_id,
        "column": 0,
        "step": 1,
        "branches": [asdict(b) for b in branches]
    })
    await asyncio.sleep(0.8)

    # Column 1: Entanglement gate (cross-source synthesis)
    branches = quantum_loop.entanglement(
        branches,
        {"urls": request.urls, "reasoning_config": config},
        step=2,
        entanglement_strength=entanglement_strength,
    )
    reasoning_sessions[session_id] = {"step": 2, "branches": branches, "status": "running"}
    if reasoning_store is not None:
        reasoning_store.save_session(session_id, 2, branches)

    await ws_hub.broadcast({
        "type": "circuit_entanglement",
        "session_id": session_id,
        "column": 1,
        "step": 2,
        "branches": [asdict(b) for b in branches]
    })
    await asyncio.sleep(0.8)

    # Column 2: Barrier gate (synchronization checkpoint)
    branches = quantum_loop.barrier(branches, step=3)
    reasoning_sessions[session_id] = {"step": 3, "branches": branches, "status": "running"}
    await ws_hub.broadcast({
        "type": "circuit_barrier",
        "session_id": session_id,
        "column": 2,
        "step": 3,
        "branches": [asdict(b) for b in branches]
    })
    await asyncio.sleep(0.8)

    # Dispatch to orchestrator
    angle_summary = "; ".join(b.hypothesis for b in branches)
    analysis_prompt = (
        f"Analyze these research sources{f' on {request.topic}' if request.topic else ''}. "
        f"Consider these analytical angles: {angle_summary}. "
        f"Sources: {', '.join(request.urls[:20])}"
    )
    try:
        task = orchestrator.submit("research", {"prompt": analysis_prompt})
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    await ws_hub.broadcast({
        "type": "task_submitted",
        "session_id": session_id,
        "task_id": task.task_id
    })

    return {
        "session_id": session_id,
        "task_id": task.task_id,
        "branches": [asdict(branch) for branch in branches],
    }


@router.post("/api/v1/research/scrape")
def scrape_site(request: ScrapeSiteRequest) -> dict[str, Any]:
    """Scrape a homepage for its latest posts and extract each post's content,
    for sites that don't publish an RSS/Atom feed. Applies per-domain rate
    limiting and honors robots.txt."""
    try:
        result = site_scraper.scrape_site(request.homepage_url, request.post_limit)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    if request.persist:
        domain = site_scraper._domain(request.homepage_url)
        for post in result["posts"]:
            research_memory.save_source(post["link"], domain, request.homepage_url, keywords=[domain])

    return result
