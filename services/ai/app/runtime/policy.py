"""Policy engine (agent-runtime.md; spec section 3): pure decisions, no I/O.

It answers "may this tool call run?" and "may the loop continue?". The model never decides a
limit. Phase 3 adds the medicine rule: a plan that would send a medicine word as a search
query is refused (`check_tool_call`), and every answer text passes `evaluate_text`, which
replaces a text that claims availability (any text about a medicine; any text when every
result is `unknown`, which is always true in v1) with a fixed template.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.contracts.parts import NoticePart, NoticePayload, UserPart
from app.contracts.runs import RunFailReason
from app.contracts.tools import ToolCall
from app.core.ids import uuid7
from app.core.limits import LimitHit
from app.core.run_context import RunContext
from app.runtime.medicine import availability_claim, is_medicine_request, normalise
from app.runtime.texts import text as template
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
    # Phase 3. `medicine`: the request is about a medicine (intent or keyword check).
    # `medicine_terms`: normalised need texts that must never be sent as a search query.
    medicine: bool = False
    medicine_terms: set[str] = field(default_factory=set)


@dataclass(frozen=True)
class TextCheck:
    text: str
    replaced: bool
    reason: str | None = None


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
        if call.name == "places.search" and self._medicine_query(state, call):
            return PolicyDecision(allowed=False, reason="medicine_rule")
        return OK

    @staticmethod
    def _medicine_query(state: AgentState, call: ToolCall) -> bool:
        """The drug name is never sent as `q` (agent-runtime.md 4.6 step 2)."""
        q = call.arguments.get("q")
        if not isinstance(q, str) or not q.strip():
            return False
        norm = normalise(q)
        return is_medicine_request(q) or any(term and term in norm for term in state.medicine_terms)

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

    def evaluate_text(self, ctx: RunContext, state: AgentState, text: str) -> TextCheck:
        """The last line of defence, independent of the model (agent-runtime.md 4.6 step 5)."""
        if state.medicine and availability_claim(text, strict=True):
            return TextCheck(template("medicine", ctx.locale), True, "medicine_rule")
        if availability_claim(text, strict=False):
            # v1: every availability is `unknown`, so no answer may claim one.
            return TextCheck(template("found", ctx.locale), True, "availability_claim")
        return TextCheck(text, False)

    def guard_parts(
        self, ctx: RunContext, state: AgentState, parts: list[UserPart]
    ) -> list[UserPart]:
        """The output guard on built parts, independent of how they were built.

        Every text part is re-checked, every card is forced to `availability: unknown`, and a
        medicine request always carries the `medicineUnknown` notice (streaming-protocol 5.2).
        """
        out: list[UserPart] = []
        for part in parts:
            if part.type == "text":
                checked = self.evaluate_text(ctx, state, part.payload.text)
                if checked.replaced:
                    part = part.model_copy(
                        update={"payload": part.payload.model_copy(update={"text": checked.text})}
                    )
            elif part.type == "place_cards":
                items = [
                    i.model_copy(
                        update={"availability": "unknown", "availability_checked_at": None}
                    )
                    for i in part.payload.items
                ]
                part = part.model_copy(
                    update={"payload": part.payload.model_copy(update={"items": items})}
                )
            out.append(part)
        if state.medicine and not any(
            p.type == "notice" and p.payload.notice_key == "medicineUnknown" for p in out
        ):
            out.append(
                NoticePart(
                    part_id=str(uuid7()),
                    message_id=out[0].message_id if out else str(uuid7()),
                    ordinal=len(out),
                    created_at=datetime.now(UTC),
                    payload=NoticePayload(notice_key="medicineUnknown", level="warning"),
                )
            )
        return out

    def check_response(self, ctx: RunContext, state: AgentState, text: str) -> str:
        return self.evaluate_text(ctx, state, text).text if text else text
