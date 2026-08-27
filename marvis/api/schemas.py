"""Pydantic request models for the Marvis HTTP API.

Moved verbatim out of `marvis/main.py` during the router split; shapes are
unchanged so existing clients and tests are unaffected.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class SuperpositionRequest(BaseModel):
    """Input payload for spawning reasoning branches."""

    prompt: str
    candidate_paths: list[str] = Field(default_factory=list)


class EntanglementRequest(BaseModel):
    """Input payload for synchronizing shared state across branches."""

    shared_state: dict[str, Any]


class MeasurementRequest(BaseModel):
    """Input payload for HITL branch collapse."""

    selected_branch_id: str
    reviewer: str
    rationale: str


class TaskRequest(BaseModel):
    """Input payload for creating an orchestrated task."""

    capability: str
    payload: dict[str, Any] = Field(default_factory=dict)


class TaskCompleteRequest(BaseModel):
    """Input payload for completing an orchestrated task."""

    result: dict[str, Any] = Field(default_factory=dict)


class WikiArticleRequest(BaseModel):
    title: str
    content: str
    links: list[str] = Field(default_factory=list)


class WikiVaultSaveRequest(BaseModel):
    folder: str = "/"
    title: str
    content: str
    tags: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
    session_id: str | None = None
    chaos: dict[str, Any] | None = None


class RewindRequest(BaseModel):
    state_id: str


class GitTraverseRequest(BaseModel):
    owner: str
    repo: str
    sha: str = "main"
    year: str | None = None


class DiffParseRequest(BaseModel):
    raw_diff: str


class CircuitCompileRequest(BaseModel):
    """Input payload for compiling a placed circuit into a reasoning-loop config."""

    circuit: list[list[str]]


class GateOpRequest(BaseModel):
    """One placed gate in the gate-based circuit grid (see marvis/quantum/circuit.py)."""

    gate: str
    qubit: int
    column: int
    target: int | None = None
    param: float | None = None
    label: str | None = None


class CircuitCompileV2Request(BaseModel):
    """Input payload for the additive, richer circuit compiler. No persistence --
    `{qubit_count, gates, bindings}` in, a superset reasoning config out."""

    qubit_count: int = 3
    gates: list[GateOpRequest] = Field(default_factory=list)
    bindings: dict[str, str] = Field(default_factory=dict)


class ResearchAnalyzeRequest(BaseModel):
    """Input payload for on-command agentic analysis of research sources."""

    urls: list[str] = Field(default_factory=list)
    topic: str | None = None
    reasoning_config: dict[str, Any] | None = None


class ResearchChatRequest(BaseModel):
    """Input payload for one turn of the chat-first research workspace."""

    message: str
    use_search: bool = False
    reasoning_config: dict[str, Any] | None = None


class ResearchDorkRequest(BaseModel):
    """Standalone one-shot dork+ground request, outside any chat thread."""

    topic: str
    sources: list[str] = Field(default_factory=list)
    count: int = 5


class SaveResearchEntryRequest(BaseModel):
    """Compose selected chat turns (or the whole thread) into a Wiki Vault entry."""

    title: str
    folder: str = "/"
    tags: list[str] = Field(default_factory=list)
    content: str | None = None
    turn_ids: list[str] = Field(default_factory=list)


class ScrapeSiteRequest(BaseModel):
    """Input payload for the homepage -> latest-posts -> content scraper."""

    homepage_url: str
    post_limit: int = 5
    persist: bool = False


class ResearchAggregateRequest(BaseModel):
    """Input payload for aggregating and deduping source lists."""

    list_urls: list[str] = Field(default_factory=list)
    filter_domain: str | None = None
    persist: bool = False
    use_default: bool = False
    source_label: str | None = None
    session_id: str | None = None
    """When set alongside use_default+source_label, the step's result is
    also autosaved into the named session -- durable even if the browser
    closes the instant this request resolves."""
    list_ids: list[str] = Field(default_factory=list)
    """User-owned source list ids (see /api/v1/source-lists) to resolve and
    merge in additively, ahead of the use_default/list_urls branches, which
    stay behaviorally unchanged when this is empty."""


class CreateSessionRequest(BaseModel):
    """Input payload for creating a new resumable research session."""

    name: str
    reasoning_config: dict[str, Any] | None = None


class UpdateSessionRequest(BaseModel):
    """Partial update payload for a research session; all fields optional."""

    name: str | None = None
    reasoning_config: dict[str, Any] | None = None
    custom_result: dict[str, Any] | None = None
    scrape_results: dict[str, Any] | None = None
    analyze_result: dict[str, Any] | None = None
    filter_domain: str | None = None
    persist_flag: bool | None = None


class SaveSessionStepRequest(BaseModel):
    """Input payload for durably recording one curated-pipeline step."""

    source_label: str
    result: dict[str, Any]


class CreateClusterRequest(BaseModel):
    """Input payload for creating a cluster on the drag-and-drop board."""

    name: str
    color: str | None = None
    position: int = 0


class UpdateClusterRequest(BaseModel):
    """Partial update payload for a cluster; all fields optional."""

    name: str | None = None
    color: str | None = None
    position: int | None = None


class CreateSourceListRequest(BaseModel):
    """Input payload for creating a new user-owned source list."""

    label: str
    description: str | None = None
    position: int = 0


class UpdateSourceListRequest(BaseModel):
    """Partial update payload for a source list; all fields optional."""

    label: str | None = None
    description: str | None = None
    position: int | None = None


class ForkSourceListRequest(BaseModel):
    """Input payload for adopting a seed list into an editable copy."""

    new_label: str


class AddSourceListEntryRequest(BaseModel):
    """Input payload for adding a URL entry to a source list."""

    url: str
    note: str | None = None
    position: int = 0
    enabled: bool = True


class UpdateSourceListEntryRequest(BaseModel):
    """Partial update payload for a source list URL entry."""

    url: str
    note: str | None = None
    position: int | None = None
    enabled: bool | None = None


class RemoveSourceListEntryRequest(BaseModel):
    """Input payload for removing a URL entry from a source list."""

    url: str


class IngestDispatchRequest(BaseModel):
    """Input payload for dispatching an ingest item: analyze it, add its URL
    to a source list, or (placeholder) seed a circuit from it."""

    action: str
    list_id: str | None = None
    topic: str | None = None


class CreatePersonaRequest(BaseModel):
    """Input payload for creating a user-authored persona."""

    name: str
    model: str
    system_prompt: str = ""
    capabilities: list[str] = Field(default_factory=list)
    requests_per_minute: int = 15
    requests_per_day: int = 1500
    color: str | None = None
    # None (default) = automatic: only compress under TPM pressure (see
    # GenAIClient.generate_content). A value = always compress this
    # persona's prompts at that temperature.
    compression_temperature: float | None = None


class UpdatePersonaRequest(BaseModel):
    """Partial update of a persona's editable fields."""

    name: str | None = None
    model: str | None = None
    system_prompt: str | None = None
    capabilities: list[str] | None = None
    requests_per_minute: int | None = None
    requests_per_day: int | None = None
    color: str | None = None
    archived: bool | None = None
    compression_temperature: float | None = None


class ForkPersonaRequest(BaseModel):
    """Input payload for forking a (seed) persona into an editable copy."""

    new_name: str


class SavePersonaBeliefRequest(BaseModel):
    """Input payload for manually injecting/updating a persona belief."""

    key: str
    value: object = None
    confidence: float = 0.5
    source: str | None = None


class CreateCircuitRequest(BaseModel):
    """Input payload for creating a persisted circuit."""

    name: str
    description: str | None = None
    qubit_count: int = 3
    gates: list[GateOpRequest] = Field(default_factory=list)
    bindings: dict[str, str] = Field(default_factory=dict)


class UpdateCircuitRequest(BaseModel):
    """Partial update of a persisted circuit's editable fields."""

    name: str | None = None
    description: str | None = None
    qubit_count: int | None = None
    gates: list[GateOpRequest] | None = None
    bindings: dict[str, str] | None = None


class AttachCircuitRequest(BaseModel):
    """Input payload for attaching a circuit to a persona and/or session."""

    persona_id: str | None = None
    session_id: str | None = None


class RunCircuitRequest(BaseModel):
    """Input payload for executing a persisted circuit via `run_circuit`."""

    prompt: str = "Analyze this topic"
    urls: list[str] = Field(default_factory=list)


class AddClusterMemberRequest(BaseModel):
    """Input payload for dropping a source onto a cluster. `from_cluster_id`
    makes a drag between two clusters a single atomic request instead of a
    delete-then-add pair that can half-fail and lose the item."""

    item_value: str
    item_kind: str = "url"
    note: str | None = None
    from_cluster_id: str | None = None


class CreateReviewItemRequest(BaseModel):
    """Input payload for creating a spaced-repetition review item."""

    subject_kind: str
    subject_ref: str
    title: str | None = None
    notes: str | None = None


class GradeReviewItemRequest(BaseModel):
    """Input payload for grading a review item (SM-2), 0..5."""

    grade: int


class CreatePriorityRequest(BaseModel):
    """Input payload for creating an Eisenhower-matrix priority item."""

    subject_kind: str
    subject_ref: str
    urgent: bool = False
    important: bool = False
    position: int = 0


class CreateFocusSessionRequest(BaseModel):
    """Input payload for starting a Pomodoro focus session."""

    planned_minutes: int
    subject_kind: str | None = None
    subject_ref: str | None = None


class EndFocusSessionRequest(BaseModel):
    """Input payload for ending a Pomodoro focus session."""

    completed: bool = True
    interruptions: int = 0


class ResearchChatRequest(BaseModel):
    """Input payload for multi-turn research chat."""

    message: str
    use_search: bool = True
    reasoning_config: dict[str, Any] | None = None


class ResearchDorkRequest(BaseModel):
    """Input payload for standalone Google-dorking search."""

    topic: str
    sources: list[str] = Field(default_factory=list)
    count: int = 5
    temperature: float = 0.7


class SaveResearchEntryRequest(BaseModel):
    """Input payload for saving selected turns to the durable Wiki Vault."""

    title: str
    folder: str = "/"
    tags: list[str] = Field(default_factory=list)
    turn_ids: list[str] = Field(default_factory=list)

