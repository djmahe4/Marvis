# Marvis

Marvis is a quantum-inspired multi-agent research framework combining parallel reasoning hypothesis loops with robust, rate-limited agentic task execution and a premium React dashboard.

---

## Architecture & Features

### 🌌 1. Quantum-Inspired Reasoning Loop
Models decision-making by splitting queries into parallel belief state branches:
- **Superposition**: Generates up to 3 divergent hypothesis paths.
- **Entanglement**: Injects shared context/evidence, dynamically updating confidence scores across all active branches.
- **Measurement**: Collapses the superposition into a single concrete outcome based on Human-in-the-Loop (HITL) review.
- **Quantum Memory**: Captures reversible snapshot timelines allowing state rewinding.

### 🤖 2. Active Agent Task Orchestration
Converts a passive state machine into an active execution engine:
- **Cap Concurrency**: Enforces parallel execution thresholds.
- **Non-blocking Offloading**: Executes SDK I/O calls off the main event loop thread via `asyncio.to_thread`.
- **WebSocket Broadcast**: Emits real-time state broadcasts (`task_queued`, `task_running`, `task_completed`) to connected clients.
- **GenAI Client**: Integrates Google GenAI SDK with strict rate enforcement:
  - Global/Per-model **15 RPM** limits (sliding window backoff).
  - Model-specific **RPD** caps (`gemma-4-31b-it`: 1500, `gemma-4-26b`: 1500, `gemini-3.1-flash-lite`: 500, `gemini-3.5-flash-lite`: 500 — faster and more token-efficient than 3.1-lite).
  - **Round-Robin Capability Routing**: when multiple agents share a capability (e.g. both Knowledge Curator models cover `wiki`/`search`/`terminology`), the registry alternates between them per request, so interchangeable models split load instead of one's RPD budget being exhausted while an equally capable one sits idle.
  - **Key Rotation Fallback**: Seamlessly shifts to `GEMINI_API_KEY_SECONDARY` if the primary key experiences a failure, falling back to exponential retry if both keys are exhausted.

### 📚 3. Phase 2 Knowledge & Search
- **Entangled Quantum Wiki**: A workspace database linking articles with quantum relationships.
- **Durable Wiki Vault**: Folder-aware wiki with YAML frontmatter, `[[wikilinks]]`, and `@mention` autocomplete — written through to markdown files on disk (`MARVIS_DATA_DIR/vault/`) and restored at boot, so saved research survives a restart. Frontmatter carries `tags`, `sources`, `session_id`, and `chaos` params, making entries filterable and traceable back to the research thread that produced them.
- **Grover-Enhanced Search**: Amplifies semantic retrieval keyword matches using Grover-inspired reflection-about-the-mean amplification, applied to both the legacy wiki and the vault.
- **CVE v5 GitHub Fetcher**: Dynamic API parser fetching security entries directly from the official `cvelistV5` repository.
- **Temporal Snapshot Timeline**: Preserves state timelines of the wiki, supporting complete environment rollbacks — persisted to disk, so rollback history survives a backend restart.

### 🔭 4. Research Aggregation, Feeds & Scraping
- **Source-List Aggregator**: Fetches GitHub-hosted blog/feed lists (README/blob/tree/raw), extracts every referenced URL, dedupes, and groups the result by domain.
- **RSS/Atom Resolution**: Any discovered feed URL is resolved via `feedparser` into its real entries (title, link, published date), not left as an opaque link.
- **Cross-List Correlation**: Domains referenced by more than one curated source list are flagged as cross-referenced — a signal of corroborated, widely-cited sources.
- **Curated Pipeline, Step-Through**: Six built-in cybersecurity source lists (`netbiosX/CyberSec-Blogs`, `iNadeemDev/cyber-threat-intel-rss-feeds`, `muchdogesec/awesome_threat_intel_blogs`, `mr-r3b00t/cyber_rss`, `lwkb808/allinfosecnews_sources`, `TalEliyahu/awesome-security-newsletters`), run one at a time and reviewed before continuing, rather than all at once.
- **Homepage Scraper (No RSS)**: For sites without a feed — discovers likely post links on a homepage and extracts each post's title/text with a readability-style heuristic. Applies per-domain rate limiting and honors `robots.txt`.
- **Persistent Source Index**: Discovered sources are saved to a searchable SQLite index (`ResearchMemory`).
- **On-Command Agentic Analysis**: A dedicated `Research Scout` agent synthesizes gathered sources only when explicitly triggered — never automatically — seeded by a reasoning-loop configuration (see below).
- **Browsable Source Index**: A merged view of every curated GitHub blog/RSS list plus user-owned source lists and per-domain counts of sources actually indexed so far — surfaced in the Research Workspace's Sources drawer.

### 🔍 5. Grounded Dork Search Agent
- **Google Dorking Query Generation**: A cheap model (`gemini-3.1-flash-lite`) turns a topic (plus any sources already gathered in the session) into a handful of `site:`/`filetype:`/`inurl:`/`intitle:`/`after:` dorking queries.
- **Search-Grounded Answering**: A single call to a grounding-capable model (`gemini-2.5-flash`) with the Gemini `google_search` tool attached lets the model actually run web searches while answering — the dork queries are hints, not a rigid script.
- **Full Transparency**: Every grounded turn returns the dorks generated, the queries Google actually executed (`grounding_metadata.web_search_queries`), citations with source URLs, token usage, model, and sampling temperature — rendered in the chat UI's "How this was answered" disclosure and the background-search results tray.
- **Deep History Condensing**: Chat threads longer than the recent-context window aren't simply truncated — older turns are folded into one turn via PQDC compression followed by a single LLM summarization call, keeping long-running research conversations coherent without unbounded prompt growth.

### 💾 6. Disk Persistence, Sessions & Cluster Board
Nearly every piece of state that used to live only in memory (curated-pipeline step progress, the wiki, temporal snapshots, the reasoning timeline, and the agent task queue) is now write-through persisted to SQLite and restored at boot:
- **Resumable Research Sessions**: Curated-pipeline step results, custom aggregate results, scrape results, the on-command analyze result, and the applied reasoning config are saved under a named session, so you can pause a research pass and resume it later — even after a full restart.
- **Cluster Board**: Drag sources (or domains) into user-named clusters to manually group them, independent of the automatic cross-list correlation — native HTML5 drag-and-drop, no extra frontend dependency.
- **Crash-Safe Task Queue**: A task that was `RUNNING` when the backend died is restored as a terminal `INTERRUPTED` state on the next boot (never silently re-fired and never left stuck occupying a concurrency slot forever).
- **Opt-in, zero risk to existing behavior**: every store is wired in via a `store=None`-by-default kwarg; set `MARVIS_PERSIST=0` to run fully in-memory, matching the original behavior exactly.

### 🎙️ 7. Pure Offline Whisper STT & Voice Processing
- **Offline Local Model Execution**: Full support for OpenAI Whisper (`whisper-base`, `whisper-turbo`, `whisper-large-v3`) running locally via PyTorch with zero cloud audio dependency.
- **Server Startup Warmup Cache**: `WhisperModelCache` singleton preloads weights in host RAM during server initialization for sub-second, zero-cold-start inference.
- **Dual-Engine Speech Controller**: Combines in-browser Web Speech API recognition with automatic backend Whisper offline fallback. Includes pronunciation grading and IPA phoneme feedback.

### ⚛️ 8. Interactive 3D Simulations & Live In-Browser Sandbox
- **3D Quantum Bloch Sphere**: Built with Three.js and React Three Fiber (`@react-three/fiber`), providing real-time qubit state vector manipulation, gate operators ($H, X, Y, Z, S, T$), and Cartesian coordinate calculations.
- **3D DFIR Cyber Incident Graph**: Interactive network topology graph visualizer simulating lateral movements, compromised hosts, and 1-click active node isolation.
- **Dynamic Live Sandbox**: Safe in-browser sandbox runner with live code editing and HTML5/Canvas/Pyodide execution.

### 🧠 9. Cognitive Wellness & Study Toolkit
- **Spaced Repetition Flashcards**: SuperMemo SM-2 math ($R = e^{-t/S}$) for spaced memory retention with interactive 1–5 star rating cards.
- **Eisenhower Priority Matrix**: Interactive 4-quadrant urgency/importance task manager persisted to SQLite.
- **Neurodivergent & Sensory Grounding**: 5-4-3-2-1 sensory grounding checklists, CBT cognitive reframing prompts, and 4-7-8 box breathing animation.

### 📑 10. Transparent RAG, arXiv HTML5 & robots.txt Ingestion
- **Robots.txt Permission Auditing**: Validates crawler permissions via `RobotFileParser` before network requests.
- **Manual Ingestion Fallback**: Seamlessly switches to manual text processing if external endpoints restrict crawlers or require paywalls.
- **arXiv HTML5 Paper Extraction**: Native parser for arXiv HTML5 documents (`https://arxiv.org/html/...`), extracting sections, equations, abstracts, and auto-compiling WikiVault markdown entries.
- **Sub-50ms Transparent RAG**: Stress-tested on 100k+ word corpora with cosine similarity score provenance, token accounting, and secure link redirect validation.

### 🎨 11. React + TypeScript Glassmorphic Frontend & Single Chat Hub
- **Unified Chat Workspace**: Single-chat master interface (`UnifiedChatInterface.tsx`) integrating quick-launcher visualizers, voice controllers, inline 3D simulations, and collapsible context provenance disclosures.
- **Home Screen**: "What should I do next" guidance through the pipeline spine (Ingest → Sources → Personas → Circuits → Research → Knowledge).
- **Ingest Composer**: Universal text/image/URL/GitHub-list input; drops into the research pipeline or seeds a circuit run.
- **Personas Gallery & Editor**: Fork the 5 seeded personas, customize system prompts, track beliefs and interaction history, visualize competence per topic.
- **Circuit Studio**: Real drag-and-drop gate grid (8 columns, add/remove qubits), bind each qubit lane to a persona, draw CNOT control→target links, delete gates, save circuits, and compile to see the lanes breakdown. "Apply as Reasoning Config" pushes the compiled config into an in-flight research session.
- **Source List Manager**: Adopt the 9 curated cybersecurity source lists as seeds, customize them, or create new ones. URLs stored to disk, searchable.
- **Research Workspace (chat-first)**: A calm research notebook where chat is the main stage — multi-turn conversation with a per-turn "run background search" toggle, idle-state suggested prompts, and a "How this was answered" disclosure showing dork queries/citations/tokens. Everything else is progressive disclosure: a collapsible left library (research threads + tag-filterable Wiki Vault entries), a background-search status pill that expands into a pinnable results tray, a Sources drawer (curated pipeline, source lists, saved-source search, browsable GitHub-list index), a Load Blog/Content drawer (homepage scraper), a Tools dropdown (chaos/quantum params, on-command AI analysis, cluster board), and a floating action bar (Save Entry, Add Source, Load Blog, Export). "Save Entry" writes tagged markdown straight into the durable Wiki Vault.
- **Wiki Vault**: Folder tree sidebar, markdown editor with frontmatter pills and interactive `[[wikilinks]]`, `@mention` autocomplete against `/api/v1/wiki/mentions` — backed by the durable, disk-persisted `WikiVaultStore`.
- **Wiki & CVE & Timeline**: Real search against `/api/v1/wiki?query=` (with Grover relevance scores), CVE lookup against `/api/v1/cve/{id}`, and a scrollable timeline of snapshots from `/api/v1/timeline` with working "Rewind here" buttons.
- **Agent Queue Visualizer**: Real-time WebSocket streaming of task queues and executions.
- **Learning Analytics**: Live RPD/TPM usage charts per model via `/api/v1/genai/rpd/{model}`.

---

## Quickstart

### Prerequisites
Make sure you have `uv` and `node` / `npm` installed.

### Fastest path: `dev.py`
A single script sets up `.env`, validates your config, installs frontend deps if missing, and boots both servers together with prefixed, streamed output:
```bash
uv sync
uv run python dev.py
```
On first run this creates `.env.example` (if missing) and `.env` (copied from it) and warns if `GEMINI_API_KEY` isn't set yet. Fill in your keys in `.env` and re-run. Backend: `http://localhost:8000` (docs at `/docs`). Frontend: `http://localhost:5173`. Ctrl+C shuts down both cleanly, including uvicorn's `--reload` child process.

### Manual path
If you'd rather run each piece yourself:

**1. Set environment variables** (or copy `.env.example` to `.env`):
```bash
export GEMINI_API_KEY="your-primary-key"
export GEMINI_API_KEY_SECONDARY="your-secondary-fallback-key" # Optional
export GITHUB_TOKEN="your-github-token" # Optional, avoids aggressive GitHub API rate limits
```

**2. Run backend:**
```bash
uv sync
uv run uvicorn marvis.main:app --reload
```
API Docs will be available at `http://localhost:8000/docs`.

**3. Run frontend:**
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` to access the Marvis workspace.

### Disk persistence
Everything (wiki, temporal snapshots, reasoning timeline, task queue, research sessions, clusters, chat turns) is persisted to SQLite by default (`MARVIS_DB_PATH`, default `cve_memory.db`). The Wiki Vault persists separately as markdown files under `MARVIS_DATA_DIR/vault/` (default `marvis_data/vault/`), one `.md` per document with YAML frontmatter, restored at boot. Set `MARVIS_PERSIST=0` to run fully in-memory instead, matching the original pre-persistence behavior (the vault falls back to in-memory-only too).

---

## Testing

Run all unit and integration tests:
```bash
uv run python -m pytest tests/
```
Use `pytest`, not `unittest discover` — some test modules use bare pytest-style functions rather than `unittest.TestCase`, and `unittest discover` silently skips those.
