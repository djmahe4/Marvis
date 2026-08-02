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
  - Model-specific **RPD** caps (`gemma-4-31b-it`: 1500, `gemma-4-27b-a4b`: 1500, `gemini-3.1-flash-lite`: 500, `gemini-3.5-flash-lite`: 500 — faster and more token-efficient than 3.1-lite).
  - **Round-Robin Capability Routing**: when multiple agents share a capability (e.g. both Knowledge Curator models cover `wiki`/`search`/`terminology`), the registry alternates between them per request, so interchangeable models split load instead of one's RPD budget being exhausted while an equally capable one sits idle.
  - **Key Rotation Fallback**: Seamlessly shifts to `GEMINI_API_KEY_SECONDARY` if the primary key experiences a failure, falling back to exponential retry if both keys are exhausted.

### 📚 3. Phase 2 Knowledge & Search
- **Entangled Quantum Wiki**: A workspace database linking articles with quantum relationships.
- **Grover-Enhanced Search**: Amplifies semantic retrieval keyword matches using Grover-inspired reflection-about-the-mean amplification.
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

### 💾 5. Disk Persistence, Sessions & Cluster Board
Nearly every piece of state that used to live only in memory (curated-pipeline step progress, the wiki, temporal snapshots, the reasoning timeline, and the agent task queue) is now write-through persisted to SQLite and restored at boot:
- **Resumable Research Sessions**: Curated-pipeline step results, custom aggregate results, scrape results, the on-command analyze result, and the applied reasoning config are saved under a named session, so you can pause a research pass and resume it later — even after a full restart.
- **Cluster Board**: Drag sources (or domains) into user-named clusters to manually group them, independent of the automatic cross-list correlation — native HTML5 drag-and-drop, no extra frontend dependency.
- **Crash-Safe Task Queue**: A task that was `RUNNING` when the backend died is restored as a terminal `INTERRUPTED` state on the next boot (never silently re-fired and never left stuck occupying a concurrency slot forever).
- **Opt-in, zero risk to existing behavior**: every store is wired in via a `store=None`-by-default kwarg; set `MARVIS_PERSIST=0` to run fully in-memory, matching the original behavior exactly.

### 🎨 6. React + TypeScript Glassmorphic Frontend
A gorgeous dark-mode workspace app (`frontend/`) with a real router and react-query, structured as:
- **Home Screen**: "What should I do next" guidance through the pipeline spine (Ingest → Sources → Personas → Circuits → Research → Knowledge).
- **Ingest Composer**: Universal text/image/URL/GitHub-list input; drops into the research pipeline or seeds a circuit run.
- **Personas Gallery & Editor**: Fork the 5 seeded personas, customize system prompts, track beliefs and interaction history, visualize competence per topic.
- **Circuit Studio**: Real drag-and-drop gate grid (8 columns, add/remove qubits), bind each qubit lane to a persona, draw CNOT control→target links, delete gates, save circuits, and compile to see the lanes breakdown. "Apply as Reasoning Config" pushes the compiled config into an in-flight research session.
- **Source List Manager**: Adopt the 9 curated cybersecurity source lists as seeds, customize them, or create new ones. URLs stored to disk, searchable.
- **Research Workspace**: Curated-pipeline stepper, custom aggregate input, homepage scraper, on-command AI analysis, session manager, and cluster board.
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
Everything (wiki, temporal snapshots, reasoning timeline, task queue, research sessions, clusters) is persisted to SQLite by default (`MARVIS_DB_PATH`, default `cve_memory.db`). Set `MARVIS_PERSIST=0` to run fully in-memory instead, matching the original pre-persistence behavior.

---

## Testing

Run all unit and integration tests:
```bash
uv run python -m pytest tests/
```
Use `pytest`, not `unittest discover` — some test modules use bare pytest-style functions rather than `unittest.TestCase`, and `unittest discover` silently skips those.
