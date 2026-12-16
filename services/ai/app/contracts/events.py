"""Run events the runtime emits (streaming-protocol.md section 4). Phase 2 emits them into an
`EventSink`; the SSE endpoints that serve them are Phase 4.

Only the payloads the runtime produces are modelled here. `workspace.updated`,
`approval.required` and `heartbeat` come with the phases that need them.
Deviation: `tool` is a plain string (the registry decides the names), not a closed Literal.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import Field

from app.contracts.base import ContractModel
from app.contracts.runs import AgentPhase, RunFailReason, RunOutcome

AiEventType = Literal[
    "run.started",
    "agent.thinking",
    "tool.started",
    "tool.completed",
    "message.delta",
    "run.completed",
    "run.failed",
]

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
    seq: int = Field(ge=1)
    at: datetime
    payload: dict[str, object]
