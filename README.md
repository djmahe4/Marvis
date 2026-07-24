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
  - Model-specific **RPD** caps (`gemma-4-31b-it`: 1500, `gemma-4-27b-a4b`: 1500, `gemini-flash-3.1-lite`: 500).
  - **Key Rotation Fallback**: Seamlessly shifts to `GEMINI_API_KEY_SECONDARY` if the primary key experiences a failure, falling back to exponential retry if both keys are exhausted.

### 📚 3. Phase 2 Knowledge & Search
- **Entangled Quantum Wiki**: A workspace database linking articles with quantum relationships.
- **Grover-Enhanced Search**: Amplifies semantic retrieval keyword matches using Grover-inspired reflection-about-the-mean amplification.
- **CVE v5 GitHub Fetcher**: Dynamic API parser fetching security entries directly from the official `cvelistV5` repository.
- **Temporal Snapshot Timeline**: Preserves state timelines of the wiki, supporting complete environment rollbacks.

### 🔭 4. Research Aggregation, Feeds & Scraping
- **Source-List Aggregator**: Fetches GitHub-hosted blog/feed lists (README/blob/tree/raw), extracts every referenced URL, dedupes, and groups the result by domain.
- **RSS/Atom Resolution**: Any discovered feed URL is resolved via `feedparser` into its real entries (title, link, published date), not left as an opaque link.
- **Cross-List Correlation**: Domains referenced by more than one curated source list are flagged as cross-referenced — a signal of corroborated, widely-cited sources.
- **Curated Pipeline, Step-Through**: Six built-in cybersecurity source lists (`netbiosX/CyberSec-Blogs`, `iNadeemDev/cyber-threat-intel-rss-feeds`, `muchdogesec/awesome_threat_intel_blogs`, `mr-r3b00t/cyber_rss`, `lwkb808/allinfosecnews_sources`, `TalEliyahu/awesome-security-newsletters`), run one at a time and reviewed before continuing, rather than all at once.
- **Homepage Scraper (No RSS)**: For sites without a feed — discovers likely post links on a homepage and extracts each post's title/text with a readability-style heuristic. Applies per-domain rate limiting and honors `robots.txt`.
- **Persistent Source Index**: Discovered sources are saved to a searchable SQLite index (`ResearchMemory`).
- **On-Command Agentic Analysis**: A dedicated `Research Scout` agent synthesizes gathered sources only when explicitly triggered — never automatically — seeded by a reasoning-loop configuration (see below).

### 🎨 5. React + TypeScript Glassmorphic Frontend
A gorgeous dark-mode web app (`frontend/`) structured with:
- **Wiki Search & CVE Tool**: Grover-boosted search interface, article creation, dynamic CVE database viewer, and timeline rewinder.
- **Quantum Circuit Visualizer**: Graphical interface to place Hadamard (`H`), `CNOT`, and Pauli-X (`X`) gates on Qubits. "Measure / Collapse" compiles the circuit into a reasoning-loop configuration (branch count, entanglement strength, depth) instead of a simulated measurement, which can then be applied to Research analysis.
- **Research Tab**: The source aggregator, curated-pipeline stepper, homepage scraper, and on-command AI analysis panel described above.
- **Agent Queue Visualizer**: Real-time WebSocket timeline monitoring agent queues and task executions.
- **Learning Analytics**: Bar charts tracking RPD usage and task statistics via Recharts.

---

## Quickstart

### Prerequisites
Make sure you have `uv` and `node` / `npm` installed.

### 1. Set Environment Variables
```bash
export GEMINI_API_KEY="your-primary-key"
export GEMINI_API_KEY_SECONDARY="your-secondary-fallback-key" # Optional
```

### 2. Run Backend
```bash
uv sync
uv run uvicorn marvis.main:app --reload
```
API Docs will be available at `http://localhost:8000/docs`.

### 3. Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` to access the Marvis workspace.

---

## Testing

Run all unit and integration tests:
```bash
uv run python -m unittest discover tests/
```
