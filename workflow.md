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
    Registry -->|security, cve, ctf| Agent2["Security Analyst (gemma-4-27b-a4b)"]
    Registry -->|search, terminology, wiki - round-robin| Agent3a["Knowledge Curator Fast (gemini-flash-3.5-lite)"]
    Registry -->|search, terminology, wiki - round-robin| Agent3b["Knowledge Curator (gemini-flash-3.1-lite)"]
    Registry -->|research, search| Agent4["Research Scout (gemini-flash-3.1-lite)"]
    
    Agent1 -->|Limit: 1500 RPD| GenAI["GenAIClient"]
    Agent2 -->|Limit: 1500 RPD| GenAI
    Agent3a -->|Limit: 500 RPD| GenAI
    Agent3b -->|Limit: 500 RPD| GenAI
    Agent4 -->|Limit: 500 RPD| GenAI
```

---

## 4. Circuit Builder → Reasoning Loop Configuration

The Circuit Builder does not run a real quantum simulation — it deterministically **compiles** the placed gates into parameters for the Quantum-Inspired Reasoning Loop above (§1). This is a pure mapping, no LLM call involved.

```mermaid
graph TD
    Circuit["Placed Circuit (gates per qubit row)"] --> Compile["POST /api/v1/circuit/compile"]
    Compile -->|count of H gates, capped at max_branches| Branches["branches"]
    Compile -->|count of CNOT gates, capped at 1.0| Entanglement["entanglement_strength"]
    Compile -->|any X gate present| Invert["invert bias flag"]
    Compile -->|longest per-qubit gate chain| Depth["reasoning_depth"]
    
    Branches --> Config[Reasoning Config]
    Entanglement --> Config
    Invert --> Config
    Depth --> Config
    
    Config -->|"Apply as Reasoning Config" in UI| Analyze["POST /api/v1/research/analyze"]
    Analyze -->|branches seeds| Superposition["quantum_loop.superposition()"]
    Analyze -->|entanglement_strength scales confidence bump| EntanglementPhase["quantum_loop.entanglement()"]
    Analyze -->|submits research-capability task| Orchestrator["Task Orchestrator (§2, unchanged)"]
```

Important distinction: this only customizes the **Reasoning Loop's** parameters (branch breadth, cross-branch confidence coupling) for one research-analysis run. It does **not** change the **Active Agent Orchestration Loop's** mechanics (§2) — capability routing, `max_parallel`, RPM/RPD limits, and key rotation all behave identically regardless of the circuit.

---

## 5. Research Aggregation Pipeline (separate from the two core loops)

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

## 6. Disk Persistence & Restart Semantics

Every in-memory structure above (`wiki.articles`, `temporal_system._snapshots`, `quantum_loop.memory._timeline`, `reasoning_sessions`, and the orchestrator's `_tasks`/`_queue`) is write-through persisted to SQLite. The in-memory objects remain the source of truth for every read — persistence only mirrors writes to disk and restores from it once, at boot, before any request is served.

```mermaid
graph TD
    Boot([Process Start]) --> Config["Resolve MARVIS_DB_PATH / MARVIS_PERSIST"]
    Config -->|disabled| InMemoryOnly["All stores = None -- original in-memory-only behavior"]
    Config -->|enabled| BuildStores["Construct TemporalStore, WikiStore, ReasoningStore, TaskStore, SessionStore, ClusterStore"]

    BuildStores --> RestoreWiki["Restore wiki.articles from disk"]
    RestoreWiki -->|empty| SeedWiki["Seed the 3 default articles (only if nothing was restored)"]
    RestoreWiki -->|non-empty| SkipSeed[Skip seeding]

    BuildStores --> RestoreTemporal["Restore temporal_system._snapshots"]
    BuildStores --> RestoreReasoning["Restore quantum_loop.memory._timeline + reasoning_sessions"]
    BuildStores --> MarkOrphans["mark_orphaned_running(): any task persisted RUNNING -> INTERRUPTED"]
    MarkOrphans --> RestoreTasks["orchestrator.restore(): repopulate _tasks; requeue only QUEUED tasks"]
    RestoreTasks --> StartupHook["FastAPI startup hook: orchestrator._schedule()"]
    StartupHook --> Serving([Ready to serve requests])
```

**Why restore doesn't call `_schedule()` directly**: at module-import time there is no running asyncio event loop, and `_schedule()` flips a task's status to `RUNNING` *before* checking for one — calling it during restore would leave requeued tasks permanently stuck (marked running, nothing actually executing them). Scheduling is kicked separately from a FastAPI startup hook, once a loop genuinely exists.

**Why a RUNNING task becomes INTERRUPTED, not requeued or silently completed**: a task that was `RUNNING` when the process died has no surviving asyncio task behind it. Leaving it `RUNNING` would permanently consume a concurrency slot against `max_parallel`, deadlocking the orchestrator after enough crashes. Auto-requeuing it would re-fire a rate-limited, non-idempotent Gemini call. Marking it `COMPLETED` would lie about work that never finished. `INTERRUPTED` is therefore a new terminal `TaskStatus` — honest, frees the slot, and keeps enough state (`payload`, `assigned_agent`) that a future manual retry is a one-line `orchestrator.submit(task.capability, task.payload)`.

**Resumable research sessions** (§5's aggregation pipeline output) persist separately from the two core loops, under `research_sessions`/`research_session_steps`/`research_clusters`/`research_cluster_members` — a named session captures curated-pipeline step order/results, the custom aggregate result, scrape results, the analyze result, and the applied reasoning config, so the Research tab's step-through workflow can be paused and resumed, including across a full backend restart.

---

## 7. Quantum-Inspired Concepts in LLM Workflows

Rather than abstract quantum physics definitions, here is what these concepts do in practice during LLM reasoning workflows, along with an example.

### Practical Workflow Mapping

| Quantum Concept | Translation to LLM Workflow | Practical Benefit |
| :--- | :--- | :--- |
| **Superposition** | **Parallel Trajectory Generation**: Generating multiple candidate answers or reasoning directions simultaneously (branches). | Explores multiple divergent hypotheses (e.g., Code Path vs. Math Path) instead of committing early to one wrong line of thought. |
| **Entanglement** | **Shared State Context Synchronization**: Periodically merging context or shared intermediate discoveries between parallel branches. | Ensures that if Branch A discovers a key fact (e.g., "The database is PostgreSQL"), Branch B instantly updates its context and confidence. |
| **Measurement** | **Consensus Selection / HITL Collapse**: Evaluating all active branches and selecting/collapsing them into a single final trajectory. | Collapses theoretical possibilities into a concrete, verified final answer. |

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
