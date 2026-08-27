# Marvis System Workflow

This document illustrates the two core flows of the Marvis framework:
1. **Quantum-Inspired Reasoning Loop** (Superposition, Entanglement, and Measurement).
2. **Active Agent Orchestration Loop** (Task Submission, Capability Routing, Rate Limiting, Key Rotation, and Background execution).

---

## 1. Quantum-Inspired Reasoning Loop

This loop models decision-making by splitting analysis into parallel hypothesis branches, synchronizing their belief states, and collapsing them via human evaluation.

```mermaid
graph TD
    Start([Start Prompt]) --> Superposition[1. Superposition Phase]
    Superposition -->|Splits into | B1[Branch b1: Hypothesis A]
    Superposition -->|up to 3 paths| B2[Branch b2: Hypothesis B]
    Superposition -->|stored in Memory| B3[Branch b3: Hypothesis C]
    
    B1 & B2 & B3 --> Entanglement[2. Entanglement Phase]
    Entanglement -->|Injects Shared Context| Sync[Sync State & Evidence]
    Sync -->|Updates Confidence| B1_Conf[b1 Conf updated] & B2_Conf[b2 Conf updated] & B3_Conf[b3 Conf updated]
    
    B1_Conf & B2_Conf & B3_Conf --> Measurement[3. Measurement Phase]
    Measurement -->|HITL Decision| Collapse{Collapse Branch?}
    Collapse -->|Select selected_branch_id| Collapsed[Collapsed Branch State]
    Collapsed -->|Append Reviewer & Rationale| End([Final Decided Output])
```

---

## 2. Active Agent Orchestration Loop

This loop handles task submission, matching capabilities to specific models, executing requests safely within RPM/RPD limits, rotating keys when needed, and emitting WebSocket updates.

```mermaid
graph TD
    TaskIn([Task Request]) --> Register[Registry Lookup]
    Register -->|Match Capability| AgentSel[Select Agent & Model]
    
    AgentSel --> Submit[Submit Task to Queue]
    Submit -->|Broadcast Event| WS_Queued[WebSocket: task_queued]
    
    Submit --> Schedule{Active Workers < max_parallel?}
    Schedule -->|No| Wait[Wait in Queue]
    Schedule -->|Yes| Run[Move to RUNNING]
    Run -->|Broadcast Event| WS_Running[WebSocket: task_running]
    
    Run --> Exec[Offload to Thread via asyncio.to_thread]
    
    %% Internal GenAIClient execution block
    subgraph GenAIClient Request Loop
        Exec --> LimitCheck{Verify RPM < 15 & RPD limits}
        LimitCheck -->|RPM reached| Sleep[Sleep & Resume]
        LimitCheck -->|RPD reached| FailRPD[Raise RPD Error]
        
        LimitCheck -->|Pass limits| CallAPI[Call Google GenAI SDK]
        CallAPI -->|Success| CompleteTask[Task Completed Successfully]
        
        CallAPI -->|Failure / Error| KeyCheck{Secondary Key Configured?}
        KeyCheck -->|Yes| Rotate[Rotate to Fallback Key] --> CallAPI
        KeyCheck -->|No| Backoff[Wait & Exponential Backoff] --> CallAPI
    end
    
    CompleteTask --> Done[Complete Task & Merge Memory]
    Done -->|Broadcast Event| WS_Done[WebSocket: task_completed]
    Done --> TriggerNext[Schedule Next Task]
```

---

## 3. Model & Capability Mapping

Marvis matches tasks to models based on their registered expertise and handles rate limits per model.

```mermaid
graph TD
    Task[Client Task] -->|Requests capability| Registry[Agent Registry]
    
    Registry -->|reasoning, code, quantum| Agent1["Quantum Researcher (gemma-4-31b-it)"]
    Registry -->|security, cve, ctf| Agent2["Security Analyst (gemma-4-26b)"]
    Registry -->|search, terminology, wiki - round-robin| Agent3a["Knowledge Curator Fast (gemini-3.5-flash-lite)"]
    Registry -->|search, terminology, wiki - round-robin| Agent3b["Knowledge Curator (gemini-3.1-flash-lite)"]
    Registry -->|research, search| Agent4["Research Scout (gemini-3.1-flash-lite)"]
    
    Agent1 -->|Limit: 1500 RPD| GenAI["GenAIClient"]
    Agent2 -->|Limit: 1500 RPD| GenAI
    Agent3a -->|Limit: 500 RPD| GenAI
    Agent3b -->|Limit: 500 RPD| GenAI
    Agent4 -->|Limit: 500 RPD| GenAI
```

---

## 4. Circuit as Persona Reasoning DNA

A **circuit is not a quantum simulation**; it is a persona-bound reasoning blueprint. Each qubit lane binds optionally to a persona, and each gate type on that lane controls how that persona's branches and beliefs interact.

### Gate Semantics

| Gate | Qubit Lane Effect | Reasoning Loop Mapping |
| :--- | :--- | :--- |
| **H** (Hadamard) | Opens `branch_factor` hypotheses on this lane's persona | `superposition()` spawns branches for that persona |
| **X** (Pauli-X) | Sets `stance = "adversarial"` on this lane's branches | Hypotheses are prefixed with inversion instruction; prior confidence flipped |
| **CNOT** | Entangles control→target lanes: target only absorbs control's evidence | `entanglement()` syncs only that pair; other lanes unaffected |
| **RY** (parameterized) | `param` (0..1) scales confidence delta on this lane's branches | Multiplies `entanglement_strength * intensity` per lane |
| **MEASURE** | Flags `requires_hitl=true` at this column | Execution pauses and broadcasts branches awaiting HITL collapse |
| **BARRIER** | Snapshot boundary (column-by-column timeline) | `memory.snapshot()` captures state at this step |

### Flow

```mermaid
graph TD
    Grid["Circuit Grid: Qubits × Columns"] --> Bind["Bind Lane → Persona"]
    Bind --> Compile["POST /api/v1/circuits/{id}/compile"]
    Compile -->|per-lane H count| Branches["branches per lane"]
    Compile -->|X parity→stance| Stance["adversarial or neutral"]
    Compile -->|CNOT pairs| EntPairs["entanglement_pairs[]"]
    Compile -->|RY params| Intensity["intensity per lane"]
    Compile -->|MEASURE positions| MeasCol["measurement_columns[]"]
    
    Branches --> Config[Compiled Config]
    Stance --> Config
    EntPairs --> Config
    Intensity --> Config
    MeasCol --> Config
    
    Config -->|"Apply as Reasoning Config"| Analyze["POST /api/v1/research/analyze"]
    Analyze -->|per-lane persona| TaskRoute["Route task to persona via agent_name"]
    Analyze -->|H/X/depth on lane| Superpos["quantum_loop.superposition(lanes=[...])"]
    Analyze -->|CNOT pairs| Entangle["quantum_loop.entanglement(pairs=[...])"]
    Analyze -->|column-by-column| RunCircuit["circuit_runner.run_circuit()"]
    RunCircuit -->|at MEASURE cols| HITL["Pause & await /api/v1/reasoning/{id}/measure"]
```

### Key Difference from Legacy Circuit

**Legacy** (Phase 7 and earlier): one global reasoning config per research run, applied uniformly to all analysis branches.

**New** (Phase 9+): circuit lanes are bound to personas; each lane's gates directly control *that persona's* reasoning behavior. CNOT explicitly pairs which personas entangle. Unbound lanes fall back to the global `RESEARCH_ANALYSIS_ANGLES` defaults. This enables multi-agent reasoning where each agent has its own hypothesis space, stance, and entanglement topology.

---

## 5. Research Chat & Grounded Dork Search (chat-first workspace)

The Research Workspace is chat-first: a multi-turn conversation per session, with an optional per-turn "run background search" pass. This is a separate flow from both core loops above — it's a stateless two-stage agent call, not a reasoning-loop branch/entanglement/measurement cycle.

```mermaid
graph TD
    UserMsg([User message]) --> AppendUser["Append turn (role=user)"]
    AppendUser --> HistCheck{"History > 12 turns?"}
    HistCheck -->|No| PlainHistory["Use turns as-is"]
    HistCheck -->|Yes| Condense["condense_history(): PQDC-compress overflow turns, then one LLM summarization call"]
    Condense --> FoldedHistory["[summary turn] + last 12 turns verbatim"]

    PlainHistory --> SearchToggle{use_search?}
    FoldedHistory --> SearchToggle

    SearchToggle -->|No| PlainReply["Plain generate_content() reply"]
    SearchToggle -->|Yes| Dorks["generate_dorks(): cheap model emits site:/filetype:/inurl:/intitle:/after: queries"]
    Dorks --> Grounded["grounded_answer(): single call w/ google_search tool attached"]
    Grounded --> Extract["Extract grounding_metadata: executed queries, citations, usage"]

    PlainReply --> AppendAssistant["Append turn (role=assistant, meta=...)"]
    Extract --> AppendAssistant
    AppendAssistant --> UI["Chat UI: 'How this was answered' disclosure + Search Tray"]

    AppendAssistant --> SaveEntry["POST .../save-entry: selected turns -> Wiki Vault"]
    SaveEntry -->|frontmatter: tags/sources/session_id/chaos/dork_queries| Vault[(Wiki Vault, markdown on disk)]
```

**Why condense rather than truncate**: dropping the oldest turns outright silently discards context a later reply might need (an earlier conclusion, a source mentioned once). Folding them into one PQDC-compressed + LLM-summarized turn keeps the gist while bounding prompt growth — the same "compress under pressure, don't just cut" philosophy `GenAIClient.generate_content` already applies when a request itself is too large for a model's TPM window, reused here at the conversation-history layer.

**Why dorks are hints, not a script**: `generate_dorks` proposes queries, but the grounded call hands them to the model as suggestions alongside the actual question — the model (via the attached `google_search` tool) decides what to actually search for. `executed_queries` in the response can therefore differ from `dork_queries`; both are shown in the transparency disclosure so it's clear what was proposed versus what Google actually ran.

**Chaos mapping**: the session's `reasoning_config` (`branches`, `entanglement_strength` — the same fields §4's circuit compiler produces) maps onto the dork count and the grounded call's sampling `temperature`, so the Circuit Studio's chaos/quantum controls influence search behavior even though grounded search itself sits outside the reasoning loop.

---

## 6. Research Aggregation Pipeline (separate from the two core loops)

Source discovery/aggregation is a standalone deterministic pipeline, not part of the quantum reasoning or orchestration loops — it only feeds *inputs* (URLs/topics) into `/api/v1/research/analyze` above.

```mermaid
graph TD
    Lists["Source Lists (GitHub blob/tree/raw, curated or custom)"] --> Extract[Extract every URL via regex]
    Extract --> FeedCheck{Looks like an RSS/Atom feed?}
    FeedCheck -->|Yes| FeedParse["Resolve via feedparser into entries"]
    FeedCheck -->|No| Domain[Group by domain]
    FeedParse --> Domain
    Domain --> Correlate["Correlate domains across labeled lists"]
    Correlate --> Persist[(ResearchMemory SQLite index)]
    
    Homepage["Homepage URL (no feed)"] --> Discover["Discover post links"]
    Discover --> RobotsCheck{robots.txt allows?}
    RobotsCheck -->|Yes| Throttle["Per-domain throttle"] --> ScrapeExtract["Extract title/text"]
    RobotsCheck -->|No| Skip[Skip]
    ScrapeExtract --> Persist
    
    Persist -->|gathered URLs + topic| Analyze["POST /api/v1/research/analyze (on command only)"]
```

---

## 7. Disk Persistence & Restart Semantics

Every in-memory structure above (`wiki.articles`, `temporal_system._snapshots`, `quantum_loop.memory._timeline`, `reasoning_sessions`, and the orchestrator's `_tasks`/`_queue`) plus user-created objects (personas, circuits, source lists, ingest items, research chat turns) is write-through persisted to SQLite. The Wiki Vault (`wiki_vault`) is the one exception: it write-through persists to individual markdown files under `MARVIS_DATA_DIR/vault/` instead of SQLite, so a document is portable/editable outside Marvis and readable directly off disk. In every case the in-memory objects remain the source of truth for reads — persistence only mirrors writes and restores from disk once, at boot, before any request is served. Ingest images are stored on disk in `MARVIS_DATA_DIR/uploads/YYYY/MM/`.

```mermaid
graph TD
    Boot([Process Start]) --> Config["Resolve MARVIS_DB_PATH / MARVIS_DATA_DIR / MARVIS_PERSIST"]
    Config -->|disabled| InMemoryOnly["All stores = None -- original in-memory-only behavior; vault_dir = None too"]
    Config -->|enabled| BuildStores["Construct TemporalStore, WikiStore, ReasoningStore, TaskStore, SessionStore, ClusterStore"]

    BuildStores --> RestoreWiki["Restore wiki.articles from disk"]
    RestoreWiki -->|empty| SeedWiki["Seed the 3 default articles (only if nothing was restored)"]
    RestoreWiki -->|non-empty| SkipSeed[Skip seeding]

    BuildStores --> RestoreVault["wiki_vault.load_from_disk(): parse every *.md under vault_dir directly into self.documents (not via save_document, which would re-write every file just read back)"]
    BuildStores --> RestoreTemporal["Restore temporal_system._snapshots"]
    BuildStores --> RestoreReasoning["Restore quantum_loop.memory._timeline + reasoning_sessions"]
    BuildStores --> MarkOrphans["mark_orphaned_running(): any task persisted RUNNING -> INTERRUPTED"]
    MarkOrphans --> RestoreTasks["orchestrator.restore(): repopulate _tasks; requeue only QUEUED tasks"]
    RestoreTasks --> StartupHook["FastAPI startup hook: orchestrator._schedule()"]
    StartupHook --> Serving([Ready to serve requests])
```

**Why restore doesn't call `_schedule()` directly**: at module-import time there is no running asyncio event loop, and `_schedule()` flips a task's status to `RUNNING` *before* checking for one — calling it during restore would leave requeued tasks permanently stuck (marked running, nothing actually executing them). Scheduling is kicked separately from a FastAPI startup hook, once a loop genuinely exists.

**Why a RUNNING task becomes INTERRUPTED, not requeued or silently completed**: a task that was `RUNNING` when the process died has no surviving asyncio task behind it. Leaving it `RUNNING` would permanently consume a concurrency slot against `max_parallel`, deadlocking the orchestrator after enough crashes. Auto-requeuing it would re-fire a rate-limited, non-idempotent Gemini call. Marking it `COMPLETED` would lie about work that never finished. `INTERRUPTED` is therefore a new terminal `TaskStatus` — honest, frees the slot, and keeps enough state (`payload`, `assigned_agent`) that a future manual retry is a one-line `orchestrator.submit(task.capability, task.payload)`.

**Resumable research sessions** (§6's aggregation pipeline output) persist separately from the two core loops, under `research_sessions`/`research_session_steps`/`research_clusters`/`research_cluster_members` — a named session captures curated-pipeline step order/results, the custom aggregate result, scrape results, the analyze result, and the applied reasoning config, so the Research tab's step-through workflow can be paused and resumed, including across a full backend restart.

**Research chat turns** (§5) persist under `research_chat_turns`, keyed by `session_id` and cascade-deleted with it — each turn's `meta` (dork queries, citations, usage, chaos temperature) is stored as JSON alongside its `content`, so reloading a session's chat restores the full transparency trail, not just the text.

---

## 8. Quantum-Inspired Concepts in LLM Workflows

Rather than abstract quantum physics definitions, here is what these concepts do in practice during LLM reasoning workflows, along with an example.

### Practical Workflow Mapping

| Quantum Concept | Translation to LLM Workflow | Practical Benefit |
| :--- | :--- | :--- |
| **Superposition** | **Parallel Trajectory Generation**: Generating multiple candidate answers or reasoning directions simultaneously (branches), optionally per persona/agent. | Explores multiple divergent hypotheses (e.g., Code Path vs. Math Path) instead of committing early to one wrong line of thought. Multi-persona circuits enable each agent to explore its own hypothesis space in parallel. |
| **Entanglement** | **Shared State Context Synchronization**: Periodically merging context or shared intermediate discoveries between parallel branches (optionally per-pair via CNOT gates). | Ensures that if Branch A discovers a key fact (e.g., "The database is PostgreSQL"), Branch B instantly updates its context and confidence. CNOT bindings mean you can entangle only specific personas, not all. |
| **Measurement** | **Consensus Selection / HITL Collapse**: Evaluating all active branches and selecting/collapsing them into a single final trajectory. | Collapses theoretical possibilities into a concrete, verified final answer. Measurement gates in a circuit halt execution, requiring human review before proceeding. |
| **Persona** (new) | **Agent Identity & Evolution**: Each persona is a disk-persisted agent with system prompt, model, accumulated beliefs, interaction history, and per-topic competence. Circuits bind lanes to personas, so each agent drives its own reasoning pathway. | Enables evolving, multi-agent reasoning where specialized personas (e.g., Security Analyst for threat modeling, Quantum Researcher for architecture) each contribute their expertise and learn over time. |

### Walkthrough Example

#### 1. Input Prompt
> **User Prompt**: "Design a high-availability database cluster architecture for a financial system."

#### 2. Superposition Phase (Generating Candidates)
The system spawns three reasoning branches representing different architecture hypotheses:
*   **Branch `b1` (Hypothesis: Active-Passive Replication)**: High write performance, but has failover delay.
*   **Branch `b2` (Hypothesis: Multi-Master/Multi-Region)**: Zero-downtime, but introduces database write collision risk.
*   **Branch `b3` (Hypothesis: Distributed SQL - e.g., CockroachDB)**: Strong consistency and easy scaling, but has higher transaction latency.

#### 3. Entanglement Phase (State Synchronization)
An external task runs a benchmark query or security analysis and discovers a new requirement:
*   **Entangled Context Added**: `{"regulatory_compliance": "strict_serializable_isolation_required"}`
*   **Interference Effect**:
    *   This shared state "entangles" with the active branches.
    *   **Branch `b1`** confidence drops because active-passive replication can lead to stale reads during failovers.
    *   **Branch `b2`** confidence drops because multi-master replication makes strict serializable isolation extremely hard to enforce.
    *   **Branch `b3`** (Distributed SQL) confidence increases to `0.9` because it natively handles strict serializable isolation out-of-the-box.

#### 4. Measurement Phase (Collapse)
The reviewer reviews the logs:
*   **Review Decision**: `{"selected_branch_id": "b3", "reviewer": "Architect", "rationale": "Must guarantee strict serialization to prevent financial transaction race conditions."}`
*   **Outcome**: The superposition collapses. Branches `b1` and `b2` are discarded, and only `b3` is returned as the final architecture design.

---

## 8. Offline Whisper STT & Voice Feedback Loop

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser as VoiceController (Web Speech)
    participant FastAPI as Marvis Voice API
    participant Cache as WhisperModelCache
    participant Torch as PyTorch / Whisper Engine

    Note over FastAPI,Cache: Server Boot / Lifespan Event
    FastAPI->>Cache: preload("base") in background
    Cache->>Torch: whisper.load_model("base", in_memory=True)
    Torch-->>Cache: Model Ready in Host RAM

    User->>Browser: Speaks question / prompt
    alt Web Speech API supported
        Browser-->>Browser: Live Speech Recognition
    else Web Speech unavailable / offline fallback
        Browser->>FastAPI: POST /api/v1/voice/transcribe (audio bytes)
        FastAPI->>Cache: get_model("base")
        Cache-->>FastAPI: Reused Model Instance (Zero disk I/O)
        FastAPI->>Torch: model.transcribe(audio_file)
        Torch-->>FastAPI: {text, confidence, timestamps}
        FastAPI-->>Browser: {text, vocabulary_feedback, pronunciation_ipa}
    end
    Browser->>User: Transcribed Text populated in Chat Input
```

---

## 9. Single-Chat Dynamic Visualization Lifecycle

```mermaid
graph TD
    UserQuery([User Input via Voice or Text]) --> ChatHub[UnifiedChatInterface]
    ChatHub --> BackendQuery[API /api/v1/research/chat/message]
    
    BackendQuery --> ToolRouter{Tool / Output Classifier}
    
    ToolRouter -->|Bloch Math / Gate Ops| BlochOut[Return bloch_theta & bloch_phi]
    ToolRouter -->|DFIR Cyber Scenario| DfirOut[Return dfir_nodes & incident topology]
    ToolRouter -->|Code Execution| SandboxOut[Return sandbox_code & language]
    ToolRouter -->|RAG Ingestion / Retrieval| RagOut[Return context_transparency chunks]
    ToolRouter -->|Spaced Review| StudyOut[Return review_deck & question]
    ToolRouter -->|Neurodivergent Calm| GroundingOut[Return grounding_technique]
    
    BlochOut --> RenderBloch[Inline React Three Fiber Bloch Sphere]
    DfirOut --> RenderDfir[Inline 3D DFIR Forensics Attack Graph]
    SandboxOut --> RenderSandbox[Inline Live Sandbox Runner]
    RagOut --> RenderRag[Inline RAG Context Inspector with URL Redirect Checks]
    StudyOut --> RenderDeck[Inline SM-2 Ebbinghaus Flashcards]
    GroundingOut --> RenderGround[Inline 5-4-3-2-1 Sensory / Box Breathing Widget]
```

---

## 10. `robots.txt` & arXiv HTML5 Paper Ingestion

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Worker as ReaderJobWorker
    participant Robot as RobotFileParser
    participant HTTP as Secure Fetcher (SSRF Protected)
    participant Parser as arXiv HTML5 / Section Chunking
    participant RAG as Transparent RAG Index
    participant Vault as WikiVault Store

    User->>Worker: POST /api/v1/reader/deploy (url / manual text)
    Worker->>Robot: check_robots_allowed(url)
    alt Crawling Disallowed & No Manual Text
        Robot-->>Worker: False
        Worker-->>User: status="robots_disallowed" (Prompt for manual context fallback)
    else Crawling Allowed or User Manual Fallback
        Worker->>HTTP: fetch_url_content(url) with redirect validation
        HTTP-->>Worker: (html_content, final_url)
        Worker->>Parser: Parse <article>, <section>, equations, abstract
        Parser-->>Worker: Structured sections & tokens
        Worker->>RAG: Index hierarchical chunks with score provenance
        Worker->>Vault: Write structured markdown entry to wiki_vault/
        Worker-->>User: status="completed", flashcards, wiki_path
    end
```

---

## 11. Cavecrew Subagent Delegation Protocol

Marvis incorporates the **Cavecrew** subagent protocol (`cavecrew-investigator`, `cavecrew-builder`, `cavecrew-reviewer`) using compressed token contracts:
- **Investigator**: Strict index report `<Header>:\n- path:line — \`symbol\` — short note\ntotals: <counts>.`
- **Builder**: Exact diff blocks `<path:line-range> — <change <=10 words>.\nverified: <re-read OK | mismatch>.`
- **Reviewer**: Categorized findings `path:line: <emoji> <severity>: <problem>. <fix>.\ntotals: N🔴 N🟡 N🔵 N❓`

