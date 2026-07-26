"""FastAPI app for Phase 1 Marvis orchestration and reasoning APIs."""

from __future__ import annotations

import os
from dataclasses import asdict
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from marvis.agents.orchestration import AgentDefinition, AgentRegistry, TaskOrchestrator
from marvis.agents.task_store import TaskStore
from marvis.knowledge.temporal import Snapshot, TemporalSnapshotSystem
from marvis.knowledge.wiki import QuantumWiki
from marvis.knowledge.grover import grover_amplify
from marvis.knowledge.cve import CVEFetcher
from marvis.knowledge.git_tree import GitHubTreeTraverser
from marvis.knowledge.memory import CVEMemory, ResearchMemory
from marvis.knowledge.research import BlogResearchAggregator, DEFAULT_SOURCE_LISTS
from marvis.knowledge.scraper import SiteScraper
from marvis.knowledge.sessions import ResearchSessionStore, ClusterStore
from marvis.knowledge.state_store import TemporalStore, WikiStore
from marvis.knowledge.diff_analyzer import parse_git_diff
from marvis.knowledge.cve_context_extractor import CVEContextExtractor
from marvis.quantum.reasoning import (
    MeasurementDecision,
    QuantumMemory,
    QuantumReasoningLoop,
    circuit_to_reasoning_config,
)
from marvis.quantum.reasoning_store import ReasoningStore
from marvis.genai_client import GenAIClient


class SuperpositionRequest(BaseModel):
    """Input payload for spawning reasoning branches."""

    prompt: str
    candidate_paths: list[str] = Field(default_factory=list)


class EntanglementRequest(BaseModel):
    """Input payload for synchronizing shared state across branches."""

    shared_state: dict[str, Any]


class MeasurementRequest(BaseModel):
    """Input payload for HITL branch collapse."""

    selected_branch_id: str
    reviewer: str
    rationale: str


class TaskRequest(BaseModel):
    """Input payload for creating an orchestrated task."""

    capability: str
    payload: dict[str, Any] = Field(default_factory=dict)


class TaskCompleteRequest(BaseModel):
    """Input payload for completing an orchestrated task."""

    result: dict[str, Any] = Field(default_factory=dict)


class WikiArticleRequest(BaseModel):
    title: str
    content: str
    links: list[str] = Field(default_factory=list)


class RewindRequest(BaseModel):
    state_id: str


class GitTraverseRequest(BaseModel):
    owner: str
    repo: str
    sha: str = "main"
    year: str | None = None


class DiffParseRequest(BaseModel):
    raw_diff: str


class CircuitCompileRequest(BaseModel):
    """Input payload for compiling a placed circuit into a reasoning-loop config."""

    circuit: list[list[str]]


class ResearchAnalyzeRequest(BaseModel):
    """Input payload for on-command agentic analysis of research sources."""

    urls: list[str] = Field(default_factory=list)
    topic: str | None = None
    reasoning_config: dict[str, Any] | None = None


class ScrapeSiteRequest(BaseModel):
    """Input payload for the homepage -> latest-posts -> content scraper."""

    homepage_url: str
    post_limit: int = 5
    persist: bool = False


class ResearchAggregateRequest(BaseModel):
    """Input payload for aggregating and deduping source lists."""

    list_urls: list[str] = Field(default_factory=list)
    filter_domain: str | None = None
    persist: bool = False
    use_default: bool = False
    source_label: str | None = None
    session_id: str | None = None
    """When set alongside use_default+source_label, the step's result is
    also autosaved into the named session -- durable even if the browser
    closes the instant this request resolves."""


class CreateSessionRequest(BaseModel):
    """Input payload for creating a new resumable research session."""

    name: str
    reasoning_config: dict[str, Any] | None = None


class UpdateSessionRequest(BaseModel):
    """Partial update payload for a research session; all fields optional."""

    name: str | None = None
    reasoning_config: dict[str, Any] | None = None
    custom_result: dict[str, Any] | None = None
    scrape_results: dict[str, Any] | None = None
    analyze_result: dict[str, Any] | None = None
    filter_domain: str | None = None
    persist_flag: bool | None = None


class SaveSessionStepRequest(BaseModel):
    """Input payload for durably recording one curated-pipeline step."""

    source_label: str
    result: dict[str, Any]


class CreateClusterRequest(BaseModel):
    """Input payload for creating a cluster on the drag-and-drop board."""

    name: str
    color: str | None = None
    position: int = 0


class UpdateClusterRequest(BaseModel):
    """Partial update payload for a cluster; all fields optional."""

    name: str | None = None
    color: str | None = None
    position: int | None = None


class AddClusterMemberRequest(BaseModel):
    """Input payload for dropping a source onto a cluster. `from_cluster_id`
    makes a drag between two clusters a single atomic request instead of a
    delete-then-add pair that can half-fail and lose the item."""

    item_value: str
    item_kind: str = "url"
    note: str | None = None
    from_cluster_id: str | None = None


class WebSocketHub:
    """Minimal websocket hub for broadcasting live system events."""

    def __init__(self) -> None:
        self.connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        """Accept and track a websocket connection."""
        await websocket.accept()
        self.connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove a websocket connection if present."""
        if websocket in self.connections:
            self.connections.remove(websocket)

    async def broadcast(self, message: dict[str, Any]) -> None:
        """Send a JSON event to all connected peers."""
        for connection in list(self.connections):
            await connection.send_json(message)


def handle_status_change(task) -> None:
    """Callback triggered on task status changes to broadcast WebSocket events."""
    import asyncio
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(ws_hub.broadcast({
            "type": f"task_{task.status}",
            "task_id": task.task_id,
            "task": asdict(task)
        }))
    except RuntimeError:
        pass


def _build_orchestrator(store: TaskStore | None = None) -> TaskOrchestrator:
    """Create orchestrator with Phase 1 default agent definitions and active client."""
    registry = AgentRegistry()
    registry.register(
        AgentDefinition(
            name="Quantum Researcher",
            model="gemma-4-31b-it",
            capabilities={"reasoning", "code", "quantum"},
            requests_per_day=1500,
        )
    )
    registry.register(
        AgentDefinition(
            name="Security Analyst",
            model="gemma-4-27b-a4b",
            capabilities={"security", "cve", "ctf"},
            requests_per_day=1500,
        )
    )
    registry.register(
        AgentDefinition(
            # Faster and more token-efficient than gemini-flash-3.1-lite.
            # Shares its capability set with "Knowledge Curator" below --
            # AgentRegistry.select_by_capability round-robins between them,
            # so the two models are used interchangeably and neither one's
            # RPD budget gets exhausted alone.
            name="Knowledge Curator (Fast)",
            model="gemini-flash-3.5-lite",
            capabilities={"search", "terminology", "wiki"},
            requests_per_day=500,
        )
    )
    registry.register(
        AgentDefinition(
            name="Knowledge Curator",
            model="gemini-flash-3.1-lite",
            capabilities={"search", "terminology", "wiki"},
            requests_per_day=500,
        )
    )
    registry.register(
        AgentDefinition(
            name="Research Scout",
            model="gemini-flash-3.1-lite",
            capabilities={"research", "search"},
            requests_per_day=500,
        )
    )

    primary_key = os.environ.get("GEMINI_API_KEY") or "DUMMY_PRIMARY_KEY"
    secondary_key = os.environ.get("GEMINI_API_KEY_SECONDARY")
    genai_client = GenAIClient(primary_key=primary_key, secondary_key=secondary_key)
    
    return TaskOrchestrator(
        registry=registry,
        max_parallel=2,
        genai_client=genai_client,
        on_status_change=handle_status_change,
        store=store,
    )


app = FastAPI(title="Marvis", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ws_hub = WebSocketHub()

# --- Disk persistence configuration ---
# MARVIS_DB_PATH redirects every SQLite-backed store at once (used by
# tests/conftest.py to isolate the suite from the developer's real db).
# MARVIS_PERSIST=0 disables all persistence hooks -- every store below
# becomes None, and every opt-in class (`store=None`) reverts to the
# original in-memory-only behaviour with zero disk I/O.
DB_PATH = os.environ.get("MARVIS_DB_PATH", "cve_memory.db")
PERSIST_ENABLED = os.environ.get("MARVIS_PERSIST", "1") != "0"

if PERSIST_ENABLED:
    temporal_store = TemporalStore(db_path=DB_PATH)
    wiki_store = WikiStore(db_path=DB_PATH)
    reasoning_store = ReasoningStore(db_path=DB_PATH)
    task_store = TaskStore(db_path=DB_PATH)
    session_store = ResearchSessionStore(db_path=DB_PATH)
    cluster_store = ClusterStore(db_path=DB_PATH)
else:
    temporal_store = wiki_store = reasoning_store = task_store = None
    session_store = cluster_store = None

quantum_loop = QuantumReasoningLoop(memory=QuantumMemory(store=reasoning_store), max_branches=3)
orchestrator = _build_orchestrator(store=task_store)
reasoning_sessions: dict[str, dict[str, Any]] = {}

wiki = QuantumWiki(store=wiki_store)
temporal_system = TemporalSnapshotSystem(store=temporal_store)
cve_fetcher = CVEFetcher()
cve_memory = CVEMemory(db_path=DB_PATH)
cve_extractor = CVEContextExtractor(cve_fetcher=cve_fetcher)

research_aggregator = BlogResearchAggregator()
research_memory = ResearchMemory(db_path=DB_PATH)
site_scraper = SiteScraper()


def _seed_default_wiki() -> None:
    """The original hardcoded starter articles -- only run when the wiki is
    genuinely empty (i.e. nothing was restored from disk), so persisted
    articles are never clobbered on restart."""
    wiki.create_article("Qubit", "Fundamental unit of quantum info.")
    wiki.create_article("Superposition", "Ability to exist in multiple states.")
    wiki.create_article("Entanglement", "State synchronization between qubits.")


def _restore_persisted_state() -> None:
    """Restore-before-seed: populate in-memory structures directly from
    disk via private-attribute assignment, never via the write-through
    public methods (create_article/save_snapshot/etc), which would
    immediately re-write every row that was just read back."""
    if not PERSIST_ENABLED:
        _seed_default_wiki()
        return

    wiki.articles.update(wiki_store.load_all())
    if not wiki.articles:
        _seed_default_wiki()

    temporal_system._snapshots = [
        Snapshot(state_id=sid, data=data) for sid, data in temporal_store.load_all()
    ]

    quantum_loop.memory._timeline = reasoning_store.load_timeline()
    for session_id, session in reasoning_store.load_sessions().items():
        reasoning_sessions[session_id] = session

    orchestrator.entangled_memory.beliefs.update(task_store.load_beliefs())
    task_store.mark_orphaned_running()
    orchestrator.restore(task_store.load_tasks())


_restore_persisted_state()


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


@app.post("/api/v1/reasoning/superposition")
async def create_superposition(request: SuperpositionRequest) -> dict[str, Any]:
    """Create a reasoning session with at most three branches."""
    session_id = str(uuid4())
    branches = quantum_loop.superposition(request.prompt, request.candidate_paths)
    reasoning_sessions[session_id] = {"step": 1, "branches": branches}
    await ws_hub.broadcast({"type": "superposition", "session_id": session_id})
    return {
        "session_id": session_id,
        "branches": [asdict(branch) for branch in branches],
    }


@app.post("/api/v1/reasoning/{session_id}/entangle")
async def apply_entanglement(
    session_id: str, request: EntanglementRequest
) -> dict[str, Any]:
    """Synchronize shared state for all branches in a reasoning session."""
    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    session["step"] += 1
    branches = quantum_loop.entanglement(
        session["branches"],
        request.shared_state,
        step=session["step"],
    )
    session["branches"] = branches
    await ws_hub.broadcast({"type": "entanglement", "session_id": session_id})
    return {"branches": [asdict(branch) for branch in branches]}


@app.post("/api/v1/reasoning/{session_id}/measure")
async def collapse_measurement(
    session_id: str, request: MeasurementRequest
) -> dict[str, Any]:
    """Apply HITL decision to collapse branches to one final answer."""
    session = reasoning_sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    session["step"] += 1
    decision = MeasurementDecision(
        selected_branch_id=request.selected_branch_id,
        reviewer=request.reviewer,
        rationale=request.rationale,
    )
    try:
        collapsed = quantum_loop.measurement(
            session["branches"], decision, step=session["step"]
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    session["branches"] = [collapsed]
    await ws_hub.broadcast({"type": "measurement", "session_id": session_id})
    return {"branch": asdict(collapsed)}


@app.post("/api/v1/circuit/compile")
def compile_circuit(request: CircuitCompileRequest) -> dict[str, Any]:
    """Derive a reasoning-loop configuration (branch count, entanglement
    strength, depth) from a placed quantum circuit. Deterministic — no LLM call."""
    return circuit_to_reasoning_config(request.circuit, max_branches=quantum_loop.max_branches)


@app.post("/api/v1/tasks")
async def create_task(request: TaskRequest) -> dict[str, Any]:
    """Queue a task for capability-matched agent execution."""
    try:
        task = orchestrator.submit(request.capability, request.payload)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    await ws_hub.broadcast({"type": "task_submitted", "task_id": task.task_id})
    return asdict(task)


@app.post("/api/v1/tasks/{task_id}/complete")
async def complete_task(task_id: str, request: TaskCompleteRequest) -> dict[str, Any]:
    """Mark a running task complete and trigger queue progression."""
    if task_id not in orchestrator._tasks:
        raise HTTPException(status_code=404, detail="task not found")
    task = orchestrator.complete(task_id, request.result)
    await ws_hub.broadcast({"type": "task_completed", "task_id": task.task_id})
    return asdict(task)


@app.get("/api/v1/tasks")
def list_tasks() -> list[dict[str, Any]]:
    """List all known orchestrated tasks, newest first. Needed for restored
    (including interrupted) tasks to be visible after a restart -- the
    AgentOrchestratorVisualizer otherwise only learns about tasks from live
    WebSocket events, and boot restore intentionally emits none."""
    return [asdict(task) for task in orchestrator.list_tasks()]


@app.get("/api/v1/tasks/{task_id}")
def get_task(task_id: str) -> dict[str, Any]:
    """Fetch details for one orchestrated task."""
    if task_id not in orchestrator._tasks:
        raise HTTPException(status_code=404, detail="task not found")
    return asdict(orchestrator.get(task_id))


@app.websocket("/ws/agents")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """Websocket endpoint for real-time task and reasoning event updates."""
    await ws_hub.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_hub.disconnect(websocket)


@app.get("/api/v1/wiki")
def get_wiki(query: str = None) -> list[dict[str, Any]]:
    if not query:
        return list(wiki.articles.values())
    
    matches = []
    for article in wiki.articles.values():
        score = 0.0
        if query.lower() in article["title"].lower():
            score = 1.0
        elif query.lower() in article["content"].lower():
            score = 0.5
            
        if score > 0.0:
            item = dict(article)
            item["score"] = score
            matches.append(item)
            
    if not matches:
        return []
        
    amplified = grover_amplify(matches, iterations=1)
    return sorted(amplified, key=lambda x: x["score"], reverse=True)


@app.post("/api/v1/wiki")
def create_wiki(request: WikiArticleRequest) -> dict[str, Any]:
    article = wiki.create_article(request.title, request.content, request.links)
    import copy
    temporal_system.save_snapshot(str(uuid4()), copy.deepcopy(wiki.articles))
    return article


@app.get("/api/v1/cve/{cve_id}")
def get_cve(cve_id: str) -> dict[str, Any]:
    try:
        return cve_fetcher.fetch_cve(cve_id)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/v1/cve/{cve_id}/context")
def get_cve_context(cve_id: str) -> dict[str, Any]:
    try:
        return cve_extractor.extract_context(cve_id)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/v1/timeline")
def get_timeline() -> list[dict[str, Any]]:
    return temporal_system.get_history()


@app.post("/api/v1/timeline/rewind")
def rewind_timeline(request: RewindRequest) -> dict[str, Any]:
    try:
        wiki.articles = temporal_system.rewind_to(request.state_id)
        # wiki.articles is replaced wholesale here rather than going through
        # create_article, so the disk-backed wiki store needs an explicit
        # sync or it would retain articles this rewind just removed.
        if wiki_store is not None:
            wiki_store.replace_all(wiki.articles)
        return wiki.articles
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/v1/search")
def search(query: str = None) -> dict[str, Any]:
    if not query:
        raise HTTPException(status_code=400, detail="Query is required")
    try:
        response = orchestrator.genai_client.generate_content(
            "gemini-flash-3.1-lite", 
            query
        )
        return {"query": query, "result": response.text if hasattr(response, 'text') else str(response)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/v1/git/traverse")
def traverse_git(request: GitTraverseRequest) -> list[dict[str, Any]]:
    traverser = GitHubTreeTraverser(request.owner, request.repo)
    if request.year:
        results = traverser.traverse_cves(request.year, request.sha)
    else:
        results = traverser.traverse(request.sha)
    for res in results:
        cve_memory.save_challenge(res['id'], res['keywords'], res['path'])
    return results


@app.get("/api/v1/git/search")
def search_git(query: str) -> list[dict[str, Any]]:
    return cve_memory.search_challenges(query)


@app.post("/api/v1/diff/parse")
def parse_diff(request: DiffParseRequest) -> list[dict[str, Any]]:
    return parse_git_diff(request.raw_diff)


@app.post("/api/v1/research/aggregate")
def aggregate_research(request: ResearchAggregateRequest) -> dict[str, Any]:
    """Fetch source-list URLs, extract/resolve-feeds/dedupe/group referenced links
    by domain, correlate domains across lists, and optionally persist the unique
    set into the searchable index. Pass `use_default: true` to run the curated
    pipeline over the built-in cybersecurity blog/RSS source lists."""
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
    else:
        if not request.list_urls:
            raise HTTPException(status_code=400, detail="list_urls is required")
        source_list_label = ", ".join(request.list_urls)
        try:
            result = research_aggregator.aggregate(request.list_urls, request.filter_domain)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    if request.persist:
        for domain, urls in result["groups"].items():
            keywords = [domain] + result["correlated_domains"].get(domain, [])
            for url in urls:
                research_memory.save_source(url, domain, source_list_label, keywords=keywords)

    if request.session_id and request.use_default and request.source_label and session_store is not None:
        existing = session_store.load_session(request.session_id)
        if existing is not None:
            next_index = len(existing["step_order"]) if request.source_label not in existing["step_order"] else existing["step_order"].index(request.source_label)
            session_store.save_step(request.session_id, request.source_label, next_index, result)

    return result


@app.get("/api/v1/research/default-sources")
def get_default_research_sources() -> dict[str, list[str]]:
    """List the curated default source lists used by the built-in research pipeline."""
    return DEFAULT_SOURCE_LISTS


@app.get("/api/v1/research/sources")
def search_research_sources(query: str = "") -> list[dict[str, Any]]:
    """Search previously persisted research sources by URL, domain, or keyword."""
    return research_memory.search_sources(query)


RESEARCH_ANALYSIS_ANGLES = [
    "Thematic synthesis of key topics across sources",
    "Cross-source correlation and notable overlaps",
    "Emerging or contrarian signals worth flagging",
]


@app.post("/api/v1/research/analyze")
async def analyze_research(request: ResearchAnalyzeRequest) -> dict[str, Any]:
    """On-command agentic analysis: seed the quantum reasoning loop from a
    (optionally circuit-derived) reasoning config, then hand the synthesis
    off to the Research Scout agent via the task orchestrator. Progress
    streams over the existing /ws/agents WebSocket."""
    if not request.urls and not request.topic:
        raise HTTPException(status_code=400, detail="Provide at least one url or a topic")

    config = request.reasoning_config or circuit_to_reasoning_config(
        [[], [], []], max_branches=quantum_loop.max_branches
    )
    branch_count = config.get("branches", 1)
    entanglement_strength = config.get("entanglement_strength", 0.1)

    session_id = str(uuid4())
    prompt = request.topic or "Synthesize the following research sources"
    candidate_paths = RESEARCH_ANALYSIS_ANGLES[:branch_count]
    branches = quantum_loop.superposition(prompt, candidate_paths)
    reasoning_sessions[session_id] = {"step": 1, "branches": branches}

    branches = quantum_loop.entanglement(
        branches,
        {"urls": request.urls, "reasoning_config": config},
        step=2,
        entanglement_strength=entanglement_strength,
    )
    reasoning_sessions[session_id] = {"step": 2, "branches": branches}
    await ws_hub.broadcast({"type": "superposition", "session_id": session_id})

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
    await ws_hub.broadcast({"type": "task_submitted", "task_id": task.task_id})

    return {
        "session_id": session_id,
        "task_id": task.task_id,
        "branches": [asdict(branch) for branch in branches],
    }


@app.post("/api/v1/research/scrape")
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


def _require_session_store() -> None:
    if session_store is None:
        raise HTTPException(status_code=503, detail="Persistence is disabled (MARVIS_PERSIST=0)")


def _require_cluster_store() -> None:
    if cluster_store is None:
        raise HTTPException(status_code=503, detail="Persistence is disabled (MARVIS_PERSIST=0)")


@app.post("/api/v1/research/sessions")
def create_research_session(request: CreateSessionRequest) -> dict[str, Any]:
    """Create a new named, resumable research session."""
    _require_session_store()
    return session_store.create_session(request.name, request.reasoning_config)


@app.get("/api/v1/research/sessions")
def list_research_sessions() -> list[dict[str, Any]]:
    """List saved research sessions as lightweight summaries (never the full
    step/scrape/analyze payloads -- use GET .../sessions/{id} for those)."""
    _require_session_store()
    return session_store.list_sessions()


@app.get("/api/v1/research/sessions/{session_id}")
def get_research_session(session_id: str) -> dict[str, Any]:
    """Load a full research session -- step order/results, custom aggregate
    result, scrape results, analyze result, reasoning config, and clusters --
    everything the Research tab needs to restore itself after a reload."""
    _require_session_store()
    session = session_store.load_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session not found")
    return session


@app.put("/api/v1/research/sessions/{session_id}")
def update_research_session(session_id: str, request: UpdateSessionRequest) -> dict[str, Any]:
    """Partially update a session -- only fields provided in the request body
    are written."""
    _require_session_store()
    updated = session_store.update_session(
        session_id, **request.model_dump(exclude_unset=True)
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="session not found")
    return updated


@app.delete("/api/v1/research/sessions/{session_id}")
def delete_research_session(session_id: str) -> dict[str, Any]:
    """Delete a session and cascade-delete its steps and clusters."""
    _require_session_store()
    session_store.delete_session(session_id)
    return {"deleted": session_id}


@app.post("/api/v1/research/sessions/{session_id}/steps")
def save_research_session_step(session_id: str, request: SaveSessionStepRequest) -> dict[str, Any]:
    """Durably record one curated-pipeline (or custom) step's result under a
    session, upserting in place if that source_label was already run."""
    _require_session_store()
    existing = session_store.load_session(session_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="session not found")
    step_index = (
        existing["step_order"].index(request.source_label)
        if request.source_label in existing["step_order"]
        else len(existing["step_order"])
    )
    session_store.save_step(session_id, request.source_label, step_index, request.result)
    updated = session_store.load_session(session_id)
    return {"step_order": updated["step_order"], "step_index": step_index}


@app.delete("/api/v1/research/sessions/{session_id}/steps/{source_label:path}")
def delete_research_session_step(session_id: str, source_label: str) -> dict[str, Any]:
    """Remove one step from a session (e.g. to re-run it from scratch)."""
    _require_session_store()
    session_store.delete_step(session_id, source_label)
    updated = session_store.load_session(session_id)
    if updated is None:
        raise HTTPException(status_code=404, detail="session not found")
    return {"step_order": updated["step_order"]}


@app.get("/api/v1/research/sessions/{session_id}/clusters")
def list_session_clusters(session_id: str) -> list[dict[str, Any]]:
    """List the cluster board for one session."""
    _require_cluster_store()
    return cluster_store.list_clusters(session_id)


@app.post("/api/v1/research/sessions/{session_id}/clusters")
def create_session_cluster(session_id: str, request: CreateClusterRequest) -> dict[str, Any]:
    """Create a new named cluster on a session's drag-and-drop board."""
    _require_cluster_store()
    return cluster_store.create_cluster(session_id, request.name, request.color, request.position)


@app.patch("/api/v1/research/clusters/{cluster_id}")
def update_cluster(cluster_id: str, request: UpdateClusterRequest) -> dict[str, Any]:
    """Rename/recolor/reorder a cluster."""
    _require_cluster_store()
    updated = cluster_store.rename_cluster(cluster_id, request.name, request.color, request.position)
    if updated is None:
        raise HTTPException(status_code=404, detail="cluster not found")
    return updated


@app.delete("/api/v1/research/clusters/{cluster_id}")
def delete_cluster(cluster_id: str) -> dict[str, Any]:
    """Delete a cluster and its memberships."""
    _require_cluster_store()
    cluster_store.delete_cluster(cluster_id)
    return {"deleted": cluster_id}


@app.post("/api/v1/research/clusters/{cluster_id}/members")
def add_cluster_member(cluster_id: str, request: AddClusterMemberRequest) -> dict[str, Any]:
    """Assign a source (URL or domain) to a cluster -- this is what a
    drag-and-drop onto a cluster column calls. If `from_cluster_id` is set,
    the move happens atomically in one request instead of a delete-then-add
    pair that could half-fail and lose the item."""
    _require_cluster_store()
    if request.from_cluster_id:
        updated = cluster_store.move_member(
            request.from_cluster_id, cluster_id, request.item_value, request.item_kind
        )
    else:
        updated = cluster_store.add_member(
            cluster_id, request.item_value, request.item_kind, request.note
        )
    if updated is None:
        raise HTTPException(status_code=404, detail="cluster not found")
    return updated


@app.delete("/api/v1/research/clusters/{cluster_id}/members")
def remove_cluster_member(cluster_id: str, item_value: str) -> dict[str, Any]:
    """Remove a source from a cluster -- what dropping it back on Unassigned calls."""
    _require_cluster_store()
    updated = cluster_store.remove_member(cluster_id, item_value)
    if updated is None:
        raise HTTPException(status_code=404, detail="cluster not found")
    return updated

