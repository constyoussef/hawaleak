"""Shared tool models (fastapi-service-specification.md section 3). Provider-independent."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ToolErrorType = Literal[
    "invalid_arguments",
    "denied",
    "unauthorized",
    "not_found",
    "rate_limited",
    "timeout",
    "unavailable",
    "invalid_output",
]

# Only these are worth another attempt (agent-runtime.md 6.1).
RETRYABLE_TOOL_ERRORS: frozenset[ToolErrorType] = frozenset(
    {"timeout", "unavailable", "rate_limited"}
)


class ToolCall(BaseModel):
    """A normalised request to run one tool.

    Deviation from the spec: `name` is a plain string, not a closed `Literal`. The registry
    (not the type) decides which names exist, so tests can register fake tools and Phase 3
    adds the real ones without touching this model.
    """

    model_config = ConfigDict(frozen=True)

    call_id: str
    name: str
    arguments: dict[str, Any]


class ToolError(BaseModel):
    model_config = ConfigDict(frozen=True)

    type: ToolErrorType
    message: str
    retryable: bool


class ToolResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    call_id: str
    name: str
    ok: bool
    data: dict[str, Any] | None = None
    error: ToolError | None = None
    latency_ms: int = Field(ge=0)
    attempts: int = Field(ge=0)  # 0: denied or invalid before any attempt
    execution_id: str  # ai.tool_executions.id of the last attempt
