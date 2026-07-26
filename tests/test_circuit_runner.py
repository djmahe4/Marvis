# tests/test_circuit_runner.py
"""Tests for column-by-column circuit execution (marvis/quantum/circuit_runner.py).

genai is "mocked" by leaving TaskOrchestrator.genai_client unset (None) --
_run_task_background then no-ops instead of calling out, exactly like the
existing synchronous orchestration tests, while task submission/assignment
still runs for real. No pytest-asyncio plugin is installed in this repo, so
each test wraps its async body with asyncio.run() rather than using
`async def test_...` directly.
"""

import asyncio

from marvis.agents.orchestration import AgentDefinition, AgentRegistry, TaskOrchestrator
from marvis.api.ws import WebSocketHub
from marvis.quantum.circuit import GateOp, compile_circuit
from marvis.quantum.circuit_runner import run_circuit
from marvis.quantum.reasoning import QuantumMemory, QuantumReasoningLoop


def _build_registry() -> AgentRegistry:
    registry = AgentRegistry()
    registry.register(AgentDefinition(name="Alpha Persona", model="m1", capabilities={"research"}))
    registry.register(AgentDefinition(name="Beta Persona", model="m2", capabilities={"research"}))
    return registry


def test_run_circuit_submits_one_task_per_bound_lane_to_correct_personas() -> None:
    gates = [
        GateOp(gate="H", qubit=0, column=0),
        GateOp(gate="H", qubit=1, column=0),
        GateOp(gate="CNOT", qubit=0, column=1, target=1),
    ]
    bindings = {"0": "p-alpha", "1": "p-beta"}
    personas = {
        "p-alpha": {"persona_id": "p-alpha", "name": "Alpha Persona"},
        "p-beta": {"persona_id": "p-beta", "name": "Beta Persona"},
    }
    compiled = compile_circuit(2, gates, bindings, personas)

    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)
    quantum_loop = QuantumReasoningLoop(memory=QuantumMemory())
    ws_hub = WebSocketHub()
    reasoning_sessions: dict = {}

    async def run():
        return await run_circuit(
            compiled=compiled,
            prompt="Investigate the target",
            urls=[],
            quantum_loop=quantum_loop,
            orchestrator=orchestrator,
            persona_store=None,
            ws_hub=ws_hub,
            reasoning_sessions=reasoning_sessions,
        )

    result = asyncio.run(run())

    assert len(result["task_ids"]) == 2
    assigned = sorted(orchestrator.get(tid).assigned_agent for tid in result["task_ids"])
    assert assigned == ["Alpha Persona", "Beta Persona"]
    assert result["session_id"] in reasoning_sessions


def test_run_circuit_produces_reasoning_depth_snapshots() -> None:
    gates = [
        GateOp(gate="H", qubit=0, column=0),
        GateOp(gate="H", qubit=0, column=1),
        GateOp(gate="H", qubit=0, column=2),
        GateOp(gate="H", qubit=0, column=3),
    ]
    compiled = compile_circuit(1, gates, {}, {})
    assert compiled["reasoning_depth"] == 4

    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)
    quantum_loop = QuantumReasoningLoop(memory=QuantumMemory())
    ws_hub = WebSocketHub()

    async def run():
        return await run_circuit(
            compiled=compiled,
            prompt="p",
            urls=[],
            quantum_loop=quantum_loop,
            orchestrator=orchestrator,
            persona_store=None,
            ws_hub=ws_hub,
            reasoning_sessions={},
        )

    asyncio.run(run())

    # 1 superposition snapshot + reasoning_depth entanglement snapshots.
    assert len(quantum_loop.memory.timeline) == 1 + compiled["reasoning_depth"]


def test_run_circuit_x_lane_yields_adversarial_stance() -> None:
    gates = [GateOp(gate="X", qubit=0, column=0)]
    bindings = {"0": "p-alpha"}
    personas = {"p-alpha": {"persona_id": "p-alpha", "name": "Alpha Persona"}}
    compiled = compile_circuit(1, gates, bindings, personas)

    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)
    quantum_loop = QuantumReasoningLoop(memory=QuantumMemory())
    ws_hub = WebSocketHub()

    async def run():
        return await run_circuit(
            compiled=compiled,
            prompt="p",
            urls=[],
            quantum_loop=quantum_loop,
            orchestrator=orchestrator,
            persona_store=None,
            ws_hub=ws_hub,
            reasoning_sessions={},
        )

    result = asyncio.run(run())

    assert any(branch["stance"] == "adversarial" for branch in result["branches"])


def test_run_circuit_halts_at_measurement_and_sets_requires_hitl() -> None:
    gates = [
        GateOp(gate="H", qubit=0, column=0),
        GateOp(gate="MEASURE", qubit=0, column=0),
        GateOp(gate="H", qubit=0, column=1),
    ]
    compiled = compile_circuit(1, gates, {}, {})

    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)
    quantum_loop = QuantumReasoningLoop(memory=QuantumMemory())
    ws_hub = WebSocketHub()

    async def run():
        return await run_circuit(
            compiled=compiled,
            prompt="p",
            urls=[],
            quantum_loop=quantum_loop,
            orchestrator=orchestrator,
            persona_store=None,
            ws_hub=ws_hub,
            reasoning_sessions={},
        )

    result = asyncio.run(run())

    assert result["requires_hitl"] is True
    assert result["halted_at_column"] == 0
