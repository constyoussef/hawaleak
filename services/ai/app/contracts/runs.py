"""Run states, phases and failure reasons: the README's canonical names, exactly."""

from __future__ import annotations

from typing import Literal, get_args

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

RunOutcome = Literal["answered", "partial_results", "no_results", "clarification"]
