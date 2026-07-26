"""Agent orchestration primitives with capped concurrency and shared state."""

from __future__ import annotations

import asyncio
from collections import deque
from dataclasses import dataclass, field
from enum import StrEnum
import logging
from typing import Any, Callable
from uuid import uuid4
from marvis.genai_client import GenAIClient
from marvis.quantum.compression import compress_contents

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")


class TaskStatus(StrEnum):
    """Lifecycle states for orchestrated tasks."""

    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    INTERRUPTED = "interrupted"
    """Terminal state assigned at boot to tasks that were RUNNING when the
    previous process died. Never set during normal execution."""


@dataclass(slots=True)
class AgentDefinition:
    """Static metadata for one model-backed agent."""

    name: str
    model: str
    capabilities: set[str]
    requests_per_minute: int = 15
    requests_per_day: int = 1500
    persona_id: str | None = None
    system_prompt: str = ""
    # None = automatic (compress only under TPM pressure, in GenAIClient).
    # A value = always compress this agent's prompts at that temperature,
    # regardless of TPM pressure.
    compression_temperature: float | None = None


@dataclass(slots=True)
class AgentTask:
    """Represents a queued or running task for an agent."""

    task_id: str
    capability: str
    payload: dict[str, Any]
    status: TaskStatus = TaskStatus.QUEUED
    assigned_agent: str | None = None
    result: dict[str, Any] | None = None


@dataclass(slots=True)
class EntangledMemory:
    """Shared belief state synchronized across agents."""

    beliefs: dict[str, Any] = field(default_factory=dict)

    def merge(self, values: dict[str, Any]) -> None:
        """Merge new shared context into current beliefs."""
        self.beliefs.update(values)


class AgentRegistry:
    """Registry for capability-based agent lookup."""

    def __init__(self) -> None:
        self._agents: dict[str, AgentDefinition] = {}
        self._capability_cursor: dict[str, int] = {}

    def register(self, definition: AgentDefinition) -> None:
        """Register or replace an agent definition."""
        self._agents[definition.name] = definition

    def select_by_capability(self, capability: str) -> AgentDefinition:
        """Select an agent that supports the requested capability.

        When more than one agent shares a capability (e.g. two models both
        covering "wiki"), selection round-robins across all matches rather
        than always picking the same one -- so interchangeable models split
        load instead of one agent's RPD/RPM budget getting exhausted while
        an equally capable one sits idle."""
        matches = [agent for agent in self._agents.values() if capability in agent.capabilities]
        if not matches:
            raise ValueError(f"No agent found for capability: {capability}")
        index = self._capability_cursor.get(capability, 0) % len(matches)
        self._capability_cursor[capability] = index + 1
        return matches[index]


class TaskOrchestrator:
    """Orchestrates task queue with at most two active agents in parallel, executing tasks actively."""

    def __init__(
        self,
        registry: AgentRegistry,
        max_parallel: int = 2,
        genai_client: GenAIClient | None = None,
        on_status_change: Callable[[AgentTask], Any] | None = None,
        store: Any | None = None,
        persona_hook: Callable[[AgentTask, "AgentDefinition"], Any] | None = None,
    ) -> None:
        self.registry = registry
        self.max_parallel = max_parallel
        self.genai_client = genai_client
        self.on_status_change = on_status_change
        self.entangled_memory = EntangledMemory()
        self._queue: deque[str] = deque()
        self._tasks: dict[str, AgentTask] = {}
        self._running: set[str] = set()
        self._store = store
        self._persona_hook = persona_hook
        self._task_agents: dict[str, AgentDefinition] = {}

    def submit(
        self,
        capability: str,
        payload: dict[str, Any],
        agent_name: str | None = None,
    ) -> AgentTask:
        """Submit a task and schedule if capacity is available.

        `agent_name`, when given, bypasses capability-based selection and
        routes directly to the named agent, raising ValueError if unknown.
        """
        if agent_name is not None:
            agent = self.registry._agents.get(agent_name)
            if agent is None:
                raise ValueError(f"Unknown agent: {agent_name}")
        task = AgentTask(task_id=str(uuid4()), capability=capability, payload=payload)
        self._tasks[task.task_id] = task
        self._queue.append(task.task_id)
        if agent_name is not None:
            self._task_agents[task.task_id] = agent_name
        if self._store is not None:
            self._store.upsert_task(task, queue_index=len(self._queue) - 1)
        if self.on_status_change:
            self.on_status_change(task)
        self._schedule()
        return task

    def _schedule(self) -> None:
        """Move queued tasks into running state while under parallel cap."""
        while self._queue and len(self._running) < self.max_parallel:
            task_id = self._queue.popleft()
            task = self._tasks[task_id]
            forced_agent_name = self._task_agents.get(task_id)
            if forced_agent_name is not None:
                agent = self.registry._agents.get(forced_agent_name)
                if agent is None:
                    raise ValueError(f"Unknown agent: {forced_agent_name}")
            else:
                agent = self.registry.select_by_capability(task.capability)
            task.status = TaskStatus.RUNNING
            task.assigned_agent = agent.name
            self._running.add(task_id)
            if self._store is not None:
                self._store.upsert_task(task)

            if self.on_status_change:
                self.on_status_change(task)

            # Actively execute the task in the background
            try:
                loop = asyncio.get_running_loop()
                loop.create_task(self._run_task_background(task_id, agent))
            except RuntimeError:
                # No running event loop (e.g. synchronous tests)
                pass

    async def _run_task_background(self, task_id: str, agent: AgentDefinition) -> None:
        task = self._tasks[task_id]
        if not self.genai_client:
            logging.warning("No GenAIClient configured. Task remains in RUNNING state.")
            return

        try:
            # Extract prompt or payload content
            prompt = task.payload.get("prompt", "Hello")
            parts = task.payload.get("parts")
            contents = parts if parts else prompt
            if agent.system_prompt:
                contents = (
                    ([agent.system_prompt] + contents)
                    if isinstance(contents, list)
                    else f"{agent.system_prompt}\n\n{contents}"
                )

            # Per-persona opt-in: always compress this agent's prompts,
            # independent of GenAIClient's TPM-pressure compression path.
            if agent.compression_temperature is not None:
                contents, stats = compress_contents(
                    contents, temperature=agent.compression_temperature
                )
                logging.info(
                    f"Persona compression for {agent.name}: ratio={stats['ratio']:.2f} "
                    f"temperature={agent.compression_temperature}"
                )

            # Execute synchronous SDK call in a separate thread to avoid blocking the event loop
            response = await asyncio.to_thread(
                self.genai_client.generate_content,
                model=agent.model,
                contents=contents
            )
            result = {"response": response.text}
            self.complete(task_id, result, agent=agent)
        except Exception as e:
            logging.error(f"Task {task_id} execution failed: {e}")
            self.complete(task_id, {"error": str(e)}, agent=agent)

    def complete(
        self, task_id: str, result: dict[str, Any], agent: "AgentDefinition | None" = None
    ) -> AgentTask:
        """Mark a task completed and schedule the next queued task."""
        task = self._tasks[task_id]
        task.status = TaskStatus.COMPLETED
        task.result = result
        self._running.discard(task_id)
        self.entangled_memory.merge({task_id: result})
        if self._store is not None:
            self._store.upsert_task(task)
            self._store.save_belief(task_id, result)

        if self._persona_hook is not None:
            try:
                self._persona_hook(task, agent)
            except Exception:
                logging.exception(f"persona_hook failed for task {task_id}")

        if self.on_status_change:
            self.on_status_change(task)

        self._schedule()
        return task

    def get(self, task_id: str) -> AgentTask:
        """Get task details by identifier."""
        return self._tasks[task_id]

    def list_tasks(self) -> list[AgentTask]:
        """Return all known tasks, newest first."""
        return list(reversed(list(self._tasks.values())))

    def restore(self, persisted_tasks: list[dict[str, Any]]) -> None:
        """Repopulate _tasks/_queue from disk at boot. Deliberately does NOT
        call _schedule() — at boot there is no running event loop, and
        _schedule() flips status to RUNNING before checking for one, which
        would leave restored tasks permanently stuck (status says RUNNING,
        but no asyncio task actually exists to run them). Scheduling must be
        kicked separately once a loop is available (e.g. an app startup
        hook). Also deliberately does not invoke on_status_change — restore
        is not a state transition callers should be notified about."""
        queued: list[tuple[int, str]] = []
        for row in persisted_tasks:
            task = AgentTask(
                task_id=row["task_id"],
                capability=row["capability"],
                payload=row["payload"],
                status=TaskStatus(row["status"]),
                assigned_agent=row["assigned_agent"],
                result=row["result"],
            )
            self._tasks[task.task_id] = task
            if task.status == TaskStatus.QUEUED:
                queued.append((row.get("queue_index") or 0, task.task_id))

        for _, task_id in sorted(queued, key=lambda pair: pair[0]):
            self._queue.append(task_id)
