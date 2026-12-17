"""Planner: one model call that either asks for tools or answers (agent-runtime.md 3.3).

Phase 2 is generic (no intent frame, no Hawaleak expansion rules; those are Phase 3). The model
chooses among the registry's tools by tool calling; code decides everything else.
"""

from __future__ import annotations

from app.contracts.tools import ToolCall
from app.core.run_context import RunContext
from app.providers.base import ChatMessage, ChatRequest, ChatResponse
from app.providers.router import CallContext, ModelRouter
from app.runtime.prompts import PLAN_MAX_OUTPUT_TOKENS
from app.tools.registry import ToolRegistry


def unique_calls(calls: list[ToolCall], used: set[str]) -> list[ToolCall]:
    """Give every call an id that is non-empty and unique in the run (the provider needs a
    matching `tool` message per id, and `ai.tool_executions` is unique on it)."""
    out: list[ToolCall] = []
    for call in calls:
        cid = call.call_id
        if not cid or cid in used:
            n = len(used) + 1
            while f"call_{n}" in used:
                n += 1
            cid = f"call_{n}"
            call = call.model_copy(update={"call_id": cid})
        used.add(cid)
        out.append(call)
    return out


class ModelPlanner:
    def __init__(
        self, router: ModelRouter, registry: ToolRegistry, allowed_tools: set[str] | None = None
    ) -> None:
        self._router = router
        self._registry = registry
        self._allowed = allowed_tools

    async def plan(
        self, ctx: RunContext, messages: list[ChatMessage], iteration: int, *, tools_left: bool
    ) -> ChatResponse:
        tools = self._registry.model_schemas(self._allowed) if tools_left else []
        req = ChatRequest(
            messages=messages,
            tools=tools,
            tool_choice="auto" if tools else "none",
            max_output_tokens=PLAN_MAX_OUTPUT_TOKENS,
            task="plan",
        )
        call_ctx = CallContext(meter=ctx.meter, deadline=ctx.deadline, cancel=ctx.cancel)
        return await self._router.chat("plan", req, call_ctx, iteration=iteration)
