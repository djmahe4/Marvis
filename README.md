# Marvis

Phase 1 foundation for a quantum-inspired multi-agent framework:

- FastAPI backend with WebSocket event broadcasting
- Quantum reasoning loop with superposition (max 3 branches), entanglement, measurement, and rewindable memory snapshots
- Agent registry + capability matching + task queue orchestration (max 2 concurrent)
- HITL measurement endpoint for branch collapse

## Quickstart

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e .[dev]
uvicorn marvis.main:app --reload
```

## Tests

```bash
pytest
```

## Local Docker

```bash
docker compose up --build
```
