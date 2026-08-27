"""Every application singleton, the persistence configuration, and the
import-time restore pass.

`_restore_persisted_state()` runs at IMPORT time (as it did in the original
`marvis/main.py`), not in a FastAPI startup hook -- tests assert on restored
wiki state as soon as the module is imported.

Import direction is strictly routers -> state -> ws.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from marvis.agents.orchestration import AgentDefinition, AgentRegistry, TaskOrchestrator
from marvis.agents.task_store import TaskStore
from marvis.agents.persona_store import PersonaStore
from marvis.knowledge.temporal import Snapshot, TemporalSnapshotSystem
from marvis.knowledge.wiki import QuantumWiki
from marvis.knowledge.wiki_vault import WikiVaultStore
from marvis.knowledge.cve import CVEFetcher
from marvis.knowledge.memory import CVEMemory, ResearchMemory
from marvis.knowledge.research import DEFAULT_SOURCE_LISTS, BlogResearchAggregator
from marvis.knowledge.scraper import SiteScraper
from marvis.knowledge.sessions import ResearchSessionStore, ClusterStore
from marvis.knowledge.source_lists import SourceListStore
from marvis.knowledge.ingest_store import IngestStore
from marvis.knowledge.state_store import TemporalStore, WikiStore
from marvis.knowledge.cve_context_extractor import CVEContextExtractor
from marvis.quantum.reasoning import QuantumMemory, QuantumReasoningLoop
from marvis.quantum.reasoning_store import ReasoningStore
from marvis.quantum.circuit_store import CircuitStore
from marvis.study.store import StudyStore
from marvis.genai_client import GenAIClient
from marvis.api.ws import handle_status_change, ws_hub

# --- Disk persistence configuration ---
# MARVIS_DB_PATH redirects every SQLite-backed store at once (used by
# tests/conftest.py to isolate the suite from the developer's real db).
# MARVIS_PERSIST=0 disables all persistence hooks -- every store below
# becomes None, and every opt-in class (`store=None`) reverts to the
# original in-memory-only behaviour with zero disk I/O.
DB_PATH = os.environ.get("MARVIS_DB_PATH", "cve_memory.db")
PERSIST_ENABLED = os.environ.get("MARVIS_PERSIST", "1") != "0"

# Root for non-SQLite artefacts (uploaded images and other ingest blobs).
DATA_DIR = Path(os.environ.get("MARVIS_DATA_DIR", "marvis_data"))


# The 5 original hardcoded agent definitions, now written out as persona
# seed dicts (PersonaStore.seed_defaults / AgentDefinition-compatible shape).
# Each gets a written system_prompt reflecting its existing role -- these are
# is_seed=1 rows: read-only "examples" that fork into user-editable personas.
SEED_PERSONAS: list[dict[str, Any]] = [
    {
        "name": "Quantum Researcher",
        "model": "gemma-4-31b-it",
        "capabilities": ["reasoning", "code", "quantum"],
        "requests_per_minute": 15,
        "requests_per_day": 1500,
        "color": "#22d3ee",
        "system_prompt": (
            "You are the Quantum Researcher, a deep-reasoning agent for Marvis. "
            "You work through multi-branch hypotheses, quantum-inspired reasoning "
            "circuits, and code-level problem solving. Favor rigorous, step-by-step "
            "analysis, surface uncertainty explicitly, and connect abstract reasoning "
            "to concrete, testable conclusions."
        ),
    },
    {
        "name": "Security Analyst",
        "model": "gemma-4-26b",
        "capabilities": ["security", "cve", "ctf"],
        "requests_per_minute": 15,
        "requests_per_day": 1500,
        "color": "#f87171",
        "system_prompt": (
            "You are the Security Analyst, Marvis's specialist for vulnerability "
            "research, CVE triage, and CTF-style problem solving. Assess severity "
            "and exploitability precisely, cite CVE identifiers and affected "
            "components when relevant, and prioritize actionable, defensible "
            "security guidance over speculation."
        ),
    },
    {
        "name": "Knowledge Curator (Fast)",
        "model": "gemini-3.5-flash-lite",
        "capabilities": ["search", "terminology", "wiki"],
        "requests_per_minute": 15,
        "requests_per_day": 500,
        "color": "#60a5fa",
        "system_prompt": (
            "You are Knowledge Curator (Fast), a quick-turnaround agent for search, "
            "terminology lookup, and wiki article curation in Marvis. Keep answers "
            "concise and well-defined, favor established terminology, and structure "
            "output so it can be dropped directly into a wiki article."
        ),
    },
    {
        "name": "Knowledge Curator",
        "model": "gemini-3.1-flash-lite",
        "capabilities": ["search", "terminology", "wiki"],
        "requests_per_minute": 15,
        "requests_per_day": 500,
        "color": "#818cf8",
        "system_prompt": (
            "You are Knowledge Curator, Marvis's agent for search, terminology "
            "lookup, and wiki article curation. Keep answers concise and "
            "well-defined, favor established terminology, and structure output so "
            "it can be dropped directly into a wiki article."
        ),
    },
    {
        "name": "Research Scout",
        "model": "gemini-3.1-flash-lite",
        "capabilities": ["research", "search"],
        "requests_per_minute": 15,
        "requests_per_day": 500,
        "color": "#34d399",
        "system_prompt": (
            "You are Research Scout, Marvis's agent for wide-net research and "
            "source discovery. Surface relevant sources, summarize findings "
            "faithfully, flag conflicting or low-confidence claims, and prefer "
            "breadth and traceability over premature conclusions."
        ),
    },
]


# The seeded "Default Research Pipeline" circuit -- a 3-qubit encoding of
# the same 3-lane research flow RESEARCH_ANALYSIS_ANGLES describes, one lane
# per angle, bound to three of the SEED_PERSONAS by name. Bindings are
# resolved to persona_ids at seed time in `_seed_default_circuit`, since
# persona_ids are generated at persona-seed time, not fixed here.
DEFAULT_CIRCUIT_NAME = "Default Research Pipeline"
DEFAULT_CIRCUIT_LANE_PERSONAS = ["Quantum Researcher", "Security Analyst", "Research Scout"]
DEFAULT_CIRCUIT_GATES: list[dict[str, Any]] = [
    {"gate": "H", "qubit": 0, "column": 0},
    {"gate": "H", "qubit": 1, "column": 0},
    {"gate": "H", "qubit": 2, "column": 0},
    {"gate": "RY", "qubit": 1, "column": 1, "param": 0.6},
    {"gate": "X", "qubit": 2, "column": 1},
    {"gate": "CNOT", "qubit": 0, "column": 2, "target": 1},
    {"gate": "CZ", "qubit": 1, "column": 3, "target": 2},
    {"gate": "MEASURE", "qubit": 0, "column": 4},
]


def _agent_definition_from_persona(persona: dict[str, Any]) -> AgentDefinition:
    return AgentDefinition(
        name=persona["name"],
        model=persona["model"],
        capabilities=set(persona.get("capabilities", [])),
        requests_per_minute=persona.get("requests_per_minute", 15),
        requests_per_day=persona.get("requests_per_day", 1500),
        persona_id=persona.get("persona_id"),
        system_prompt=persona.get("system_prompt", ""),
        compression_temperature=persona.get("compression_temperature"),
    )


def _build_registry(persona_store: "PersonaStore | None") -> AgentRegistry:
    """Build the AgentRegistry from personas.

    If persistence is on, seed the 5 default personas into the store (a
    no-op after the first boot -- seed_defaults is INSERT OR IGNORE by
    name) and build the registry from what the store returns. If
    persistence is off (MARVIS_PERSIST=0, as forced by the whole test
    suite in tests/conftest.py), build the registry directly from
    SEED_PERSONAS without touching any store -- this fallback is what
    keeps every capability lookup ("No agent found for capability")
    working with zero disk I/O.
    """
    registry = AgentRegistry()
    if persona_store is not None:
        persona_store.seed_defaults(SEED_PERSONAS)
        personas = persona_store.list_personas()
        if not personas:
            personas = SEED_PERSONAS
    else:
        personas = SEED_PERSONAS

    for persona in personas:
        registry.register(_agent_definition_from_persona(persona))
    return registry


def _persona_hook(task: Any, agent: AgentDefinition | None) -> None:
    """Evolve the persona backing `agent` based on how `task` completed.

    Guarded on persona_store is not None -- with persistence off this is
    simply never invoked with a usable store, so it is a safe no-op path.
    """
    if persona_store is None or agent is None:
        return
    persona_id = agent.persona_id
    if not persona_id:
        persona = persona_store.get_by_name(agent.name)
        persona_id = persona["persona_id"] if persona else None
    if not persona_id:
        return

    result = task.result or {}
    success = "error" not in result
    persona_store.log_interaction(
        persona_id,
        kind="task",
        ref_id=task.task_id,
        topic=task.capability,
        prompt=task.payload.get("prompt") if isinstance(task.payload, dict) else None,
        outcome=result,
    )
    persona_store.bump_competence(
        persona_id, topic=task.capability, delta=0.05 if success else -0.05
    )
    persona_store.save_belief(
        persona_id,
        key=f"task:{task.task_id}",
        value=result,
        confidence=0.75 if success else 0.25,
        source="task_completion",
    )


def _build_orchestrator(store: TaskStore | None = None) -> TaskOrchestrator:
    """Create orchestrator with agent definitions sourced from personas
    (DB-backed when persistence is on, seed literals otherwise) and active
    client."""
    global genai_client
    registry = _build_registry(persona_store)

    primary_key = os.environ.get("GEMINI_API_KEY") or "DUMMY_PRIMARY_KEY"
    secondary_key = os.environ.get("GEMINI_API_KEY_SECONDARY")
    genai_client = GenAIClient(primary_key=primary_key, secondary_key=secondary_key)

    return TaskOrchestrator(
        registry=registry,
        max_parallel=2,
        genai_client=genai_client,
        on_status_change=handle_status_change,
        store=store,
        persona_hook=_persona_hook,
    )


if PERSIST_ENABLED:
    temporal_store = TemporalStore(db_path=DB_PATH)
    wiki_store = WikiStore(db_path=DB_PATH)
    reasoning_store = ReasoningStore(db_path=DB_PATH)
    task_store = TaskStore(db_path=DB_PATH)
    session_store = ResearchSessionStore(db_path=DB_PATH)
    cluster_store = ClusterStore(db_path=DB_PATH)
    persona_store = PersonaStore(db_path=DB_PATH)
    circuit_store = CircuitStore(db_path=DB_PATH)
    source_list_store = SourceListStore(db_path=DB_PATH)
    source_list_store.seed_defaults(dict(DEFAULT_SOURCE_LISTS))
    ingest_store = IngestStore(db_path=DB_PATH, data_dir=DATA_DIR)
    study_store = StudyStore(db_path=DB_PATH)
else:
    temporal_store = wiki_store = reasoning_store = task_store = None
    session_store = cluster_store = None
    persona_store = circuit_store = source_list_store = None
    ingest_store = study_store = None

def _seed_default_circuit() -> None:
    """Seed the default 3-lane research-pipeline circuit -- a no-op after
    the first boot (CircuitStore.seed_defaults is INSERT-if-absent by
    name), and a no-op entirely when persistence is off. Must run after
    persona seeding (already done by `_build_orchestrator` above) so the
    lane bindings can resolve real persona_ids."""
    if circuit_store is None or persona_store is None:
        return
    bindings: dict[str, str] = {}
    for qubit, name in enumerate(DEFAULT_CIRCUIT_LANE_PERSONAS):
        persona = persona_store.get_by_name(name)
        if persona is not None:
            bindings[str(qubit)] = persona["persona_id"]
    circuit_store.seed_defaults(
        [
            {
                "name": DEFAULT_CIRCUIT_NAME,
                "description": (
                    "The default research pipeline, encoded as a circuit: three "
                    "superposed lanes (one per RESEARCH_ANALYSIS_ANGLES entry), a "
                    "contrarian lane, a CNOT/CZ coupling, and a MEASURE checkpoint."
                ),
                "qubit_count": 3,
                "gates": DEFAULT_CIRCUIT_GATES,
                "bindings": bindings,
            }
        ]
    )


quantum_loop = QuantumReasoningLoop(memory=QuantumMemory(store=reasoning_store), max_branches=3)
orchestrator = _build_orchestrator(store=task_store)
_seed_default_circuit()
reasoning_sessions: dict[str, dict[str, Any]] = {}

wiki = QuantumWiki(store=wiki_store)
wiki_vault = WikiVaultStore(vault_dir=(DATA_DIR / "vault") if PERSIST_ENABLED else None)
temporal_system = TemporalSnapshotSystem(store=temporal_store)
cve_fetcher = CVEFetcher()
cve_memory = CVEMemory(db_path=DB_PATH)
cve_extractor = CVEContextExtractor(cve_fetcher=cve_fetcher)

research_aggregator = BlogResearchAggregator()
research_memory = ResearchMemory(db_path=DB_PATH)
site_scraper = SiteScraper()


RESEARCH_ANALYSIS_ANGLES = [
    "Thematic synthesis of key topics across sources",
    "Cross-source correlation and notable overlaps",
    "Emerging or contrarian signals worth flagging",
]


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

    wiki_vault.load_from_disk()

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

__all__ = [
    "DB_PATH",
    "PERSIST_ENABLED",
    "DATA_DIR",
    "RESEARCH_ANALYSIS_ANGLES",
    "SEED_PERSONAS",
    "DEFAULT_CIRCUIT_NAME",
    "DEFAULT_CIRCUIT_LANE_PERSONAS",
    "DEFAULT_CIRCUIT_GATES",
    "_seed_default_circuit",
    "ws_hub",
    "handle_status_change",
    "temporal_store",
    "wiki_store",
    "reasoning_store",
    "task_store",
    "session_store",
    "cluster_store",
    "persona_store",
    "circuit_store",
    "source_list_store",
    "ingest_store",
    "study_store",
    "quantum_loop",
    "orchestrator",
    "reasoning_sessions",
    "wiki",
    "wiki_vault",
    "temporal_system",
    "cve_fetcher",
    "cve_memory",
    "cve_extractor",
    "research_aggregator",
    "research_memory",
    "site_scraper",
    "_build_orchestrator",
    "_seed_default_wiki",
    "_restore_persisted_state",
]
