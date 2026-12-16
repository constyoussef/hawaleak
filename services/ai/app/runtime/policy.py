"""Policy engine (agent-runtime.md; spec section 3): pure decisions, no I/O.

It answers "may this tool call run?" and "may the loop continue?". The model never decides a
limit. The medicine rule and the response guard belong to Phase 3 and are not built here:
`check_response` is the identity until then.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.contracts.runs import RunFailReason
from app.contracts.tools import ToolCall
from app.core.limits import LimitHit
from app.core.run_context import RunContext
from app.tools.registry import ToolRegistry

PolicyReason = Literal[
    "ok",
    "tool_not_allowed",
    "budget_iterations",  # added: the spec list had no reason for the iteration limit
    "budget_tool_calls",
    "budget_tokens",
    "budget_cost",
    "deadline",
    "cancelled",
    "medicine_rule",
    "bad_arguments",
]

LIMIT_FOR_REASON: dict[str, LimitHit] = {
    "budget_iterations": "iterations",
    "budget_tool_calls": "tool_calls",
    "budget_tokens": "tokens",
    "budget_cost": "cost",
    "deadline": "deadline",
}

# What a run ends as when a limit leaves nothing to show (agent-runtime.md 5).
FAIL_FOR_LIMIT: dict[LimitHit, RunFailReason] = {
    "iterations": "iteration_limit",
    "tool_calls": "tool_limit",
    "tokens": "token_budget",
    "cost": "cost_budget",
    "deadline": "deadline_exceeded",
}


class PolicyDecision(BaseModel):
    model_config = ConfigDict(frozen=True)

    allowed: bool
    reason: PolicyReason


OK = PolicyDecision(allowed=True, reason="ok")


@dataclass
class AgentState:
    """Mutable state of the loop. Phase 3 adds candidates, radius and the rest."""

    iteration: int = 0
    calls_by_tool: dict[str, int] = field(default_factory=dict)
    successful_results: int = 0
    notes: list[str] = field(default_factory=list)  # i18n notice keys
    extra: dict[str, Any] = field(default_factory=dict)


class DefaultPolicyEngine:
    def __init__(self, registry: ToolRegistry, allowed_tools: set[str] | None = None) -> None:
        self._registry = registry
        self._allowed = allowed_tools

    def check_tool_call(self, ctx: RunContext, state: AgentState, call: ToolCall) -> PolicyDecision:
        spec = self._registry.get(call.name)
        if spec is None or (self._allowed is not None and call.name not in self._allowed):
            return PolicyDecision(allowed=False, reason="tool_not_allowed")
        if state.calls_by_tool.get(call.name, 0) >= spec.per_run_max_calls:
            return PolicyDecision(allowed=False, reason="budget_tool_calls")
        if ctx.deadline.soft_exceeded():
            return PolicyDecision(allowed=False, reason="deadline")
        return OK

    def check_continue(self, ctx: RunContext, state: AgentState) -> PolicyDecision:
        b = ctx.budget
        if ctx.cancel.is_set:
            return PolicyDecision(allowed=False, reason="cancelled")
        if ctx.deadline.soft_exceeded():
            return PolicyDecision(allowed=False, reason="deadline")
        if b.iterations >= b.limits.max_iterations:
            return PolicyDecision(allowed=False, reason="budget_iterations")
        if (
            b.input_tokens >= b.limits.max_input_tokens
            or b.output_tokens >= b.limits.max_output_tokens
        ):
            return PolicyDecision(allowed=False, reason="budget_tokens")
        if b.cost_micros + b.reserved_micros >= b.limits.max_cost_micros:
            return PolicyDecision(allowed=False, reason="budget_cost")
        return OK

    def check_response(self, ctx: RunContext, state: AgentState, text: str) -> str:
        return text  # medicine rule: Phase 3
