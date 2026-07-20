from marvis.agents.orchestration import (
    AgentDefinition,
    AgentRegistry,
    TaskOrchestrator,
    TaskStatus,
)


def _build_registry() -> AgentRegistry:
    registry = AgentRegistry()
    registry.register(
        AgentDefinition(
            name="Quantum Researcher",
            model="gemma-4-31b-it",
            capabilities={"reasoning"},
        )
    )
    registry.register(
        AgentDefinition(
            name="Security Analyst",
            model="gemma-4-27b-a4b",
            capabilities={"security"},
        )
    )
    return registry


def test_orchestrator_caps_parallel_tasks_to_two() -> None:
    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)

    t1 = orchestrator.submit("reasoning", {"prompt": "one"})
    t2 = orchestrator.submit("security", {"prompt": "two"})
    t3 = orchestrator.submit("reasoning", {"prompt": "three"})

    assert orchestrator.get(t1.task_id).status == TaskStatus.RUNNING
    assert orchestrator.get(t2.task_id).status == TaskStatus.RUNNING
    assert orchestrator.get(t3.task_id).status == TaskStatus.QUEUED


def test_completing_task_schedules_next_queued_task() -> None:
    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)
    t1 = orchestrator.submit("reasoning", {"prompt": "one"})
    _ = orchestrator.submit("security", {"prompt": "two"})
    t3 = orchestrator.submit("reasoning", {"prompt": "three"})

    orchestrator.complete(t1.task_id, {"ok": True})

    assert orchestrator.get(t3.task_id).status == TaskStatus.RUNNING
