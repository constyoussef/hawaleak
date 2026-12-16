"""Run events (streaming-protocol.md sections 3, 4 and 6).

The runtime emits them into an `EventSink` (Redis stream); the SSE endpoints serve them.
`approval.required` is modelled for the wire contract but never emitted in v1.
Deviation: `tool` is a plain string (the registry decides the names), not a closed Literal.
"""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from app.contracts.base import ContractModel
from app.contracts.parts import UserPart
from app.contracts.runs import AgentPhase, RunFailReason, RunOutcome

AiEventType = Literal[
    "run.started",
    "agent.thinking",
    "tool.started",
    "tool.completed",
    "message.delta",
    "workspace.updated",
    "approval.required",
    "run.completed",
    "run.failed",
    "heartbeat",
]
TERMINAL_EVENTS: frozenset[str] = frozenset({"run.completed", "run.failed"})
WorkspaceLayoutMode = Literal["conversation", "results", "map", "comparison", "detail"]

# agent-runtime.md phases -> ai.status.* keys (README: Agent phases).
STATUS_KEYS: dict[AgentPhase, str] = {
    "understanding": "ai.status.understanding",
    "retrieving_context": "ai.status.retrievingContext",
    "planning": "ai.status.planning",
    "executing_tools": "ai.status.searching",
    "evaluating": "ai.status.comparing",
    "responding": "ai.status.responding",
}

# streaming-protocol.md 6.9: reason -> (state, retryable, errorKey)
FAIL_TABLE: dict[RunFailReason, tuple[Literal["failed", "cancelled", "interrupted"], bool, str]] = {
    "cancelled": ("cancelled", False, "ai.error.cancelled"),
    "deadline_exceeded": ("failed", True, "ai.error.tooSlow"),
    "tool_limit": ("failed", True, "ai.error.tooComplex"),
    "iteration_limit": ("failed", True, "ai.error.tooComplex"),
    "token_budget": ("failed", False, "ai.error.limitReached"),
    "cost_budget": ("failed", False, "ai.error.limitReached"),
    "provider_unavailable": ("failed", True, "ai.error.providerDown"),
    "provider_error": ("failed", True, "ai.error.providerDown"),
    "tools_unavailable": ("failed", True, "ai.error.searchDown"),
    "tool_auth": ("failed", True, "ai.error.generic"),
    "persistence": ("failed", True, "ai.error.generic"),
    "internal_error": ("failed", True, "ai.error.generic"),
    "interrupted": ("interrupted", True, "ai.error.interrupted"),
    "service_restart": ("interrupted", True, "ai.error.interrupted"),
    "service_shutdown": ("interrupted", True, "ai.error.interrupted"),
}


class RunStartedPayload(ContractModel):
    user_message_id: str
    assistant_message_id: str
    state: Literal["running"] = "running"
    started_at: datetime
    deadline_at: datetime
    locale: Literal["ar", "en"]


class AgentThinkingPayload(ContractModel):
    phase: AgentPhase
    status_key: str = Field(pattern=r"^ai\.status\.[A-Za-z]+$")
    iteration: int = Field(ge=0)


class ToolStartedPayload(ContractModel):
    tool_execution_id: str
    tool: str
    status_key: str = Field(pattern=r"^ai\.status\.[A-Za-z]+$")


class ToolCompletedPayload(ContractModel):
    tool_execution_id: str
    tool: str
    ok: bool
    duration_ms: int = Field(ge=0)
    result_count: int | None = Field(default=None, ge=0)
    failure_kind: str | None = None


class MessageDeltaPayload(ContractModel):
    message_id: str
    part_id: str
    ordinal: int = Field(ge=0)
    text_delta: str = Field(min_length=1, max_length=2000)


class UpsertPartOp(ContractModel):
    op: Literal["upsert_part"] = "upsert_part"
    part: UserPart


class RemovePartOp(ContractModel):
    op: Literal["remove_part"] = "remove_part"
    part_id: str


class SetLayoutOp(ContractModel):
    op: Literal["set_layout"] = "set_layout"
    layout: WorkspaceLayoutMode


WorkspaceUpdatedPayload = Annotated[
    UpsertPartOp | RemovePartOp | SetLayoutOp, Field(discriminator="op")
]


class ApprovalRequiredPayload(ContractModel):
    """[FUTURE] No v1 tool needs approval; modelled so the contract is complete."""

    approval_id: str
    action_type: str
    summary_key: str
    summary_params: dict[str, str | int | float]
    expires_at: datetime


class HeartbeatPayload(ContractModel):
    pass


class RunCompletedPayload(ContractModel):
    state: Literal["completed"] = "completed"
    assistant_message_id: str
    outcome: RunOutcome
    tool_calls: int = Field(ge=0)
    duration_ms: int = Field(ge=0)
    completed_at: datetime


class RunFailedPayload(ContractModel):
    state: Literal["failed", "cancelled", "interrupted"]
    reason: RunFailReason
    error_key: str = Field(pattern=r"^ai\.error\.[A-Za-z]+$")
    retryable: bool
    has_partial_parts: bool
    failed_at: datetime


class AiEventEnvelope(ContractModel):
    id: str  # "<runId>:<seq>"
    type: AiEventType
    run_id: str
    conversation_id: str
    seq: int = Field(ge=0)  # real events 1, 2, 3 ... gapless; a heartbeat is 0
    at: datetime
    payload: dict[str, object]


# ---- the typed envelope per event type --------------------------------------------------------
# The runtime stores an `AiEventEnvelope` (payload as a dict). These typed forms are the wire
# contract: the JSON Schema export and the stream tests validate against them.
class EventBase(ContractModel):
    id: str  # "<runId>:<seq>"
    run_id: str
    conversation_id: str
    seq: int = Field(ge=0)  # 0 only for a heartbeat
    at: datetime


class RunStartedEvent(EventBase):
    type: Literal["run.started"]
    payload: RunStartedPayload


class AgentThinkingEvent(EventBase):
    type: Literal["agent.thinking"]
    payload: AgentThinkingPayload


class ToolStartedEvent(EventBase):
    type: Literal["tool.started"]
    payload: ToolStartedPayload


class ToolCompletedEvent(EventBase):
    type: Literal["tool.completed"]
    payload: ToolCompletedPayload


class MessageDeltaEvent(EventBase):
    type: Literal["message.delta"]
    payload: MessageDeltaPayload


class WorkspaceUpdatedEvent(EventBase):
    type: Literal["workspace.updated"]
    payload: WorkspaceUpdatedPayload


class ApprovalRequiredEvent(EventBase):
    type: Literal["approval.required"]
    payload: ApprovalRequiredPayload


class RunCompletedEvent(EventBase):
    type: Literal["run.completed"]
    payload: RunCompletedPayload


class RunFailedEvent(EventBase):
    type: Literal["run.failed"]
    payload: RunFailedPayload


class HeartbeatEvent(EventBase):
    type: Literal["heartbeat"]
    payload: HeartbeatPayload


AiStreamEvent = Annotated[
    RunStartedEvent
    | AgentThinkingEvent
    | ToolStartedEvent
    | ToolCompletedEvent
    | MessageDeltaEvent
    | WorkspaceUpdatedEvent
    | ApprovalRequiredEvent
    | RunCompletedEvent
    | RunFailedEvent
    | HeartbeatEvent,
    Field(discriminator="type"),
]
