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

### 🎨 4. React + TypeScript Glassmorphic Frontend
A gorgeous dark-mode web app (`frontend/`) structured with:
- **Wiki Search & CVE Tool**: Grover-boosted search interface, article creation, dynamic CVE database viewer, and timeline rewinder.
- **Quantum Circuit Visualizer**: Graphical interface to place Hadamard (`H`), `CNOT`, and Pauli-X (`X`) gates on Qubits, with measurement simulation.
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
