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


def test_select_by_capability_round_robins_across_matching_agents() -> None:
    registry = AgentRegistry()
    registry.register(AgentDefinition(name="Fast", model="model-fast", capabilities={"wiki"}))
    registry.register(AgentDefinition(name="Slow", model="model-slow", capabilities={"wiki"}))

    selections = [registry.select_by_capability("wiki").name for _ in range(5)]

    assert selections == ["Fast", "Slow", "Fast", "Slow", "Fast"]


def test_select_by_capability_single_match_always_returns_same_agent() -> None:
    registry = _build_registry()

    selections = [registry.select_by_capability("reasoning").name for _ in range(3)]

    assert selections == ["Quantum Researcher", "Quantum Researcher", "Quantum Researcher"]


def test_select_by_capability_raises_for_unknown_capability() -> None:
    registry = _build_registry()
    try:
        registry.select_by_capability("nonexistent")
        assert False, "expected ValueError"
    except ValueError as e:
        assert "nonexistent" in str(e)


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


def test_restore_repopulates_tasks_and_requeues_only_queued() -> None:
    orchestrator = TaskOrchestrator(_build_registry(), max_parallel=2)
    persisted = [
        {
            "task_id": "queued-1",
            "capability": "reasoning",
            "payload": {"prompt": "a"},
            "status": "queued",
            "assigned_agent": None,
            "result": None,
            "queue_index": 0,
        },
        {
            "task_id": "interrupted-1",
            "capability": "reasoning",
            "payload": {"prompt": "b"},
            "status": "interrupted",
            "assigned_agent": "Quantum Researcher",
            "result": None,
            "queue_index": None,
        },
        {
            "task_id": "completed-1",
            "capability": "reasoning",
            "payload": {"prompt": "c"},
            "status": "completed",
            "assigned_agent": "Quantum Researcher",
            "result": {"response": "done"},
            "queue_index": None,
        },
    ]

    orchestrator.restore(persisted)

    assert list(orchestrator._tasks.keys()) == ["queued-1", "interrupted-1", "completed-1"]
    assert list(orchestrator._queue) == ["queued-1"]
    assert orchestrator._running == set()
    assert orchestrator.get("interrupted-1").status == TaskStatus.INTERRUPTED
    assert orchestrator.get("completed-1").result == {"response": "done"}


def test_restore_does_not_invoke_on_status_change() -> None:
    calls: list[str] = []
    orchestrator = TaskOrchestrator(
        _build_registry(), max_parallel=2, on_status_change=lambda task: calls.append(task.task_id)
    )
    orchestrator.restore([
        {
            "task_id": "queued-1",
            "capability": "reasoning",
            "payload": {},
            "status": "queued",
            "assigned_agent": None,
            "result": None,
            "queue_index": 0,
        }
    ])

    assert calls == []
