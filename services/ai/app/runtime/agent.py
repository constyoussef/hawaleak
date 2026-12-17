"""The bounded agent loop (agent-runtime.md sections 2, 3.5, 4.5, 5).

plan -> (policy) -> execute tools in parallel -> observe -> plan again, until the model answers
or a limit stops it. Every exit goes through `_respond`, which builds the final text from what
the run already has. `run()` never raises for a model, budget or tool problem: it returns an
`AgentOutcome`. Only `RunCancelled` and `asyncio.CancelledError` pass through.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Awaitable, Callable

from app.contracts.events import (
    STATUS_KEYS,
    AgentThinkingPayload,
    MessageDeltaPayload,
    ToolCompletedPayload,
    ToolStartedPayload,
)
from app.contracts.runs import AgentPhase, RunFailReason
from app.contracts.tools import ToolCall, ToolError, ToolResult
from app.core.budget import BudgetExhausted, DailyBudgetExceeded
from app.core.cancel import RunCancelled
from app.core.ids import uuid7
from app.core.limits import LimitHit
from app.core.run_context import RunContext
from app.providers.base import ChatMessage, ChatRequest
from app.providers.router import (
    AllProvidersFailed,
    CallContext,
    DeadlineReached,
    ModelRouter,
)
from app.runtime.discovery import DiscoveryPipeline
from app.runtime.medicine import is_medicine_request
from app.runtime.outcome import AgentOutcome
from app.runtime.planner import ModelPlanner, unique_calls
from app.runtime.policy import (
    FAIL_FOR_LIMIT,
    LIMIT_FOR_REASON,
    AgentState,
    DefaultPolicyEngine,
)
from app.runtime.prompts import (
    ANSWER_INSTRUCTION,
    ANSWER_MAX_OUTPUT_TOKENS,
    MAX_TOOL_OBSERVATION_CHARS,
    SYSTEM_PROMPT,
)
from app.tools.discovery import DISCOVERY_TOOL_NAMES
from app.tools.executor import RegistryToolExecutor
from app.tools.registry import ToolRegistry
from app.tools.untrusted import wrap_tool_result

log = logging.getLogger(__name__)

DELTA_CHARS = 400
PARTIAL_NOTICE = "ai.notice.partialResults"

PhaseHook = Callable[[AgentPhase, int], Awaitable[None]]

__all__ = ["AgentLoop", "AgentOutcome", "PhaseHook", "observation"]


class _ToolEvents:
    """Turns executor callbacks into `tool.started` / `tool.completed` events."""

    def __init__(self, ctx: RunContext) -> None:
        self._ctx = ctx

    async def started(self, call: ToolCall, execution_id: str) -> None:
        # Name and a status key only: never the arguments (they hold the user's point).
        key = (
            "ai.status.retrievingContext"
            if call.name in ("categories.list", "areas.resolve")
            else "ai.status.searching"
        )
        await self._ctx.emit(
            "tool.started",
            ToolStartedPayload(tool_execution_id=execution_id, tool=call.name, status_key=key),
        )

    async def completed(self, result: ToolResult) -> None:
        count = None
        if result.data is not None:
            raw = result.data.get("resultCount")
            items = result.data.get("items")
            if isinstance(raw, int) and raw >= 0:
                count = raw
            elif isinstance(items, list):
                count = len(items)
        await self._ctx.emit(
            "tool.completed",
            ToolCompletedPayload(
                tool_execution_id=result.execution_id,
                tool=result.name,
                ok=result.ok,
                duration_ms=result.latency_ms,
                result_count=count,
                failure_kind=result.error.type if result.error else None,
            ),
        )


def observation(result: ToolResult) -> str:
    """What the model sees for a tool call: data or a short error, size-capped.

    The five discovery tools go through the model projection (ids, flags and sanitised
    untrusted text in a `<tool_result>` block); other tools keep the plain JSON.
    """
    if result.ok and result.data is not None and result.name in DISCOVERY_TOOL_NAMES:
        return wrap_tool_result(result.name, result.call_id, result.data)[
            :MAX_TOOL_OBSERVATION_CHARS
        ]
    body = (
        {"ok": True, "data": result.data}
        if result.ok
        else {"ok": False, "error": result.error.model_dump() if result.error else {}}
    )
    text = json.dumps(body, ensure_ascii=False)
    return text[:MAX_TOOL_OBSERVATION_CHARS]


def _denied(call: ToolCall, reason: str) -> ToolResult:
    return ToolResult(
        call_id=call.call_id,
        name=call.name,
        ok=False,
        error=ToolError(type="denied", message=reason, retryable=False),
        latency_ms=0,
        attempts=0,
        execution_id=str(uuid7()),
    )


class AgentLoop:
    def __init__(
        self,
        router: ModelRouter,
        registry: ToolRegistry,
        executor: RegistryToolExecutor,
        policy: DefaultPolicyEngine,
        *,
        allowed_tools: set[str] | None = None,
        discovery: bool = False,
        model_text: bool = False,
    ) -> None:
        self._router = router
        self._registry = registry
        self._executor = executor
        self._policy = policy
        self._planner = ModelPlanner(router, registry, allowed_tools)
        # Phase 3: with `discovery` the Hawaleak pipeline replaces the generic plan loop.
        self._discovery = (
            DiscoveryPipeline(
                router, policy, self._run_tools, self._stream_ids, model_text=model_text
            )
            if discovery
            else None
        )

    async def run(self, ctx: RunContext, text: str, on_phase: PhaseHook) -> AgentOutcome:
        state = AgentState()
        state.medicine = is_medicine_request(text)  # the keyword check backs up the intent call
        budget = ctx.budget
        messages: list[ChatMessage] = [
            ChatMessage(role="system", content=SYSTEM_PROMPT),
            ChatMessage(role="user", content=text),
        ]
        used_ids: set[str] = set()
        stop_hit: LimitHit | None = None
        provider_failure: RunFailReason | None = None

        async def phase(p: AgentPhase) -> None:
            await on_phase(p, state.iteration)
            await ctx.emit(
                "agent.thinking",
                AgentThinkingPayload(phase=p, status_key=STATUS_KEYS[p], iteration=state.iteration),
            )

        if self._discovery is not None:
            return await self._discovery.run(ctx, text, phase, state)

        while True:
            await ctx.cancel.raise_if_cancelled()
            decision = self._policy.check_continue(ctx, state)
            if not decision.allowed:
                stop_hit = LIMIT_FOR_REASON.get(decision.reason)
                break
            state.iteration += 1
            budget.iterations += 1
            await phase("planning")
            try:
                reply = await self._planner.plan(
                    ctx, messages, state.iteration, tools_left=budget.tool_calls_left() > 0
                )
            except (BudgetExhausted, DailyBudgetExceeded) as err:
                stop_hit = (
                    "tokens"
                    if isinstance(err, BudgetExhausted) and err.reason == "token_budget"
                    else "cost"
                )
                break
            except DeadlineReached:
                stop_hit = "deadline"
                break
            except AllProvidersFailed as err:
                provider_failure = err.reason
                break

            if not reply.tool_calls:
                final = self._policy.check_response(ctx, state, reply.text)
                await self._stream_text(ctx, final)
                return AgentOutcome(
                    outcome="answered" if final else "no_results",
                    text=final or None,
                    notices=state.notes,
                )

            calls = unique_calls(reply.tool_calls, used_ids)
            messages.append(ChatMessage(role="assistant", content=reply.text, tool_calls=calls))
            await phase("executing_tools")
            results, executed = await self._run_tools(ctx, state, calls)
            for call, result in zip(calls, results, strict=True):
                messages.append(
                    ChatMessage(role="tool", content=observation(result), tool_call_id=call.call_id)
                )
            await phase("evaluating")
            state.successful_results += sum(1 for r in results if r.ok)
            if executed == 0:
                # Every call was refused (tool budget spent, or policy): asking again is futile.
                stop_hit = budget.limit_hit or "tool_calls"
                break

        if stop_hit is not None:
            budget.note_limit(stop_hit)
        return await self._respond(ctx, state, messages, phase, stop_hit, provider_failure)

    async def _run_tools(
        self, ctx: RunContext, state: AgentState, calls: list[ToolCall]
    ) -> tuple[list[ToolResult], int]:
        budget = ctx.budget
        # Reserve before the group starts, so the run cannot exceed AI_MAX_TOOL_CALLS by racing.
        granted = budget.reserve_tool_calls(len(calls))
        results: dict[str, ToolResult] = {}
        to_run: list[ToolCall] = []
        for i, call in enumerate(calls):
            if i >= granted:
                results[call.call_id] = _denied(call, "tool call limit")
                continue
            decision = self._policy.check_tool_call(ctx, state, call)
            if not decision.allowed:
                budget.refund_tool_calls(1)
                results[call.call_id] = _denied(call, decision.reason)
                if decision.reason == "deadline":
                    budget.note_limit("deadline")
                continue
            state.calls_by_tool[call.name] = state.calls_by_tool.get(call.name, 0) + 1
            to_run.append(call)
        if len(calls) > granted:
            budget.note_limit("tool_calls")
        if to_run:
            try:
                ran = await self._executor.execute_many(
                    ctx, to_run, iteration=state.iteration, events=_ToolEvents(ctx)
                )
            except* RunCancelled as group:
                raise group.exceptions[0] from None
            for call, result in zip(to_run, ran, strict=True):
                results[call.call_id] = result
        return [results[c.call_id] for c in calls], len(to_run)

    async def _stream_ids(self, ctx: RunContext, text: str, message_id: str, part_id: str) -> None:
        await self._stream_text(ctx, text, message_id, part_id)

    async def _stream_text(
        self, ctx: RunContext, text: str, message_id: str | None = None, part_id: str | None = None
    ) -> None:
        if not text:
            return
        message_id = message_id or ctx.assistant_message_id or str(uuid7())
        part_id = part_id or str(uuid7())
        for ordinal, i in enumerate(range(0, len(text), DELTA_CHARS)):
            await ctx.emit(
                "message.delta",
                MessageDeltaPayload(
                    message_id=message_id,
                    part_id=part_id,
                    ordinal=ordinal,  # 0, 1, 2 ... per part, gapless (streaming-protocol 6.5)
                    text_delta=text[i : i + DELTA_CHARS],
                ),
            )

    async def _respond(
        self,
        ctx: RunContext,
        state: AgentState,
        messages: list[ChatMessage],
        phase: Callable[[AgentPhase], Awaitable[None]],
        hit: LimitHit | None,
        provider_failure: RunFailReason | None,
    ) -> AgentOutcome:
        has_results = state.successful_results > 0
        if not has_results:
            # Nothing to show: failed, with the reason the run stopped for.
            reason: RunFailReason = provider_failure or (
                FAIL_FOR_LIMIT[hit] if hit else "internal_error"
            )
            return AgentOutcome(outcome=None, fail_reason=reason, limit_hit=hit)
        await phase("responding")
        text: str | None = None
        # The answer call needs budget and time. Tokens, cost and the deadline are exactly what
        # may be gone; then the template path (notice key only, no model text) is used.
        can_answer = hit in ("iterations", "tool_calls") or (
            hit == "deadline" and not ctx.deadline.expired()
        )
        if can_answer and provider_failure is None:
            text = await self._answer_stream(ctx, messages)
        notices = [*state.notes, PARTIAL_NOTICE]
        return AgentOutcome(
            outcome="partial_results",
            text=text,
            notices=notices,
            limit_hit=hit,
            has_partial_parts=True,
        )

    async def _answer_stream(self, ctx: RunContext, messages: list[ChatMessage]) -> str | None:
        req = ChatRequest(
            messages=[*messages, ChatMessage(role="user", content=ANSWER_INSTRUCTION)],
            tool_choice="none",
            max_output_tokens=ANSWER_MAX_OUTPUT_TOKENS,
            task="answer",
        )
        call_ctx = CallContext(meter=ctx.meter, deadline=ctx.deadline, cancel=ctx.cancel)
        chunks: list[str] = []
        message_id, part_id = ctx.assistant_message_id or str(uuid7()), str(uuid7())
        try:
            async for delta in self._router.stream("answer", req, call_ctx):
                if delta.kind == "text" and delta.text:
                    chunks.append(delta.text)
                    await ctx.emit(
                        "message.delta",
                        MessageDeltaPayload(
                            message_id=message_id,
                            part_id=part_id,
                            ordinal=len(chunks) - 1,
                            text_delta=delta.text[:2000],
                        ),
                    )
        except RunCancelled:
            raise
        except (BudgetExhausted, DailyBudgetExceeded, AllProvidersFailed, DeadlineReached):
            pass  # template path: the notice key carries the message
        except Exception:
            log.exception(
                "answer stream failed", extra={"fields": {"event": "agent.answer_failed"}}
            )
        text = "".join(chunks)
        return self._policy.check_response(ctx, AgentState(), text) or None
