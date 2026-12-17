"""Run states, phases and failure reasons: the README's canonical names, exactly."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, get_args
from uuid import UUID

from pydantic import Field

from app.contracts.base import ContractModel
from app.contracts.location import LocationContext

RunState = Literal[
    "queued",
    "running",
    "awaiting_approval",
    "completed",
    "failed",
    "cancelled",
    "interrupted",
]

TERMINAL_STATES: frozenset[RunState] = frozenset(
    {"completed", "failed", "cancelled", "interrupted"}
)
ACTIVE_STATES: frozenset[RunState] = frozenset(get_args(RunState)) - TERMINAL_STATES

AgentPhase = Literal[
    "understanding",
    "retrieving_context",
    "planning",
    "executing_tools",
    "evaluating",
    "responding",
]

# streaming-protocol.md: RunFailReason (also stored in agent_runs.failure_reason).
RunFailReason = Literal[
    "cancelled",
    "deadline_exceeded",
    "tool_limit",
    "iteration_limit",
    "token_budget",
    "cost_budget",
    "provider_unavailable",
    "provider_error",
    "tools_unavailable",
    "tool_auth",
    "persistence",
    "internal_error",
    "interrupted",
    "service_restart",
    "service_shutdown",
]

# `conversational`: the message was not a search (who are you, hello, thanks, off-topic) and was
# answered from a fixed template with suggestions, no tool called.
RunOutcome = Literal["answered", "partial_results", "no_results", "clarification", "conversational"]


class ClientContext(ContractModel):
    locale: Literal["ar", "en"]
    app_version: str = Field(max_length=40)


class StartRunIn(ContractModel):
    """Body of `POST /v1/conversations/{id}/runs` (spec 6.2). NestJS validated it already."""

    run_id: UUID  # uuidv7 minted by NestJS: it is in the tool token
    text: str = Field(min_length=1, max_length=1000)
    location: LocationContext
    client_context: ClientContext
    # Forwarded to tool calls, never logged. A real token is about 500 characters; the cap keeps
    # a hostile or buggy caller from making the service hold megabytes (Phase 7 security test).
    tool_token: str = Field(min_length=1, max_length=2048, repr=False)
    tool_token_exp: int  # epoch seconds; advisory (NestJS enforces `exp`)
    client_message_id: str | None = Field(default=None, max_length=80)


class RunUsageOut(ContractModel):
    planning_iterations: int
    tool_calls: int
    input_tokens: int
    output_tokens: int


class RunStatusOut(ContractModel):
    """`AiRunStatus` of nestjs-api-specification.md 4. It carries no cost: the app sees no money."""

    id: str
    conversation_id: str
    state: RunState
    phase: AgentPhase | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    deadline_at: datetime
    failure_reason: str | None
    user_message_id: str
    assistant_message_id: str | None
    last_event_seq: int
    usage: RunUsageOut
