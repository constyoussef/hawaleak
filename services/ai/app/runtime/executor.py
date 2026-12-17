"""RunExecutor: one run from `queued` to a terminal state (spec section 7, steps 7 to 12).

It owns the lifecycle, not the thinking: it moves the state, runs `AgentLoop`, writes usage and
cost in the single terminal UPDATE, then emits exactly one terminal event. Every exit goes
through `_finish`, so "a run always ends" (agent-runtime.md principle 5).

Order matters: the database write comes first and the event second, so a client that sees
`run.completed` can already read the final row.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import redis.asyncio as aioredis

from app.contracts.events import (
    FAIL_TABLE,
    RunCompletedPayload,
    RunFailedPayload,
    RunStartedPayload,
    UpsertPartOp,
)
from app.contracts.location import parse_location
from app.contracts.parts import ErrorPart, ErrorPayload, TextPart, TextPayload, UserPart
from app.contracts.runs import AgentPhase, RunFailReason, RunState
from app.core.budget import BudgetLedger, CostMeter
from app.core.cancel import CancelSignal, RunCancelled
from app.core.events import EventSink
from app.core.ids import uuid7
from app.core.limits import Deadline, RunBudget, RunLimits
from app.core.logging import bind_context
from app.core.run_context import RunContext
from app.persistence.parts import to_record
from app.persistence.records import AssistantStatus, FinishData, PartRecord, RunRow, RunStore
from app.runtime.agent import AgentLoop, PhaseHook
from app.runtime.outcome import AgentOutcome
from app.runtime.states import assert_transition

log = logging.getLogger(__name__)

CANCEL_POLL_S = 0.5
SHUTDOWN_WRITE_TIMEOUT_S = 2.0  # spec 8.2: the interrupted write uses shield and a 2 s timeout


@dataclass(frozen=True)
class RunInput:
    text: str
    locale: Literal["ar", "en"]
    request_id: str
    tool_token: str = ""
    location: dict[str, Any] | None = None  # the run request's `location`, parsed in new_context


def _now() -> datetime:
    return datetime.now(UTC)


class RunExecutor:
    def __init__(
        self,
        store: RunStore,
        sink: EventSink,
        agent: AgentLoop,
        limits: RunLimits,
        *,
        redis: aioredis.Redis | None = None,
        ledger: BudgetLedger | None = None,
        event_ttl_s: int = 900,
    ) -> None:
        self._store = store
        self._sink = sink
        self._agent = agent
        self._limits = limits
        self._redis = redis
        self._ledger = ledger
        self._ttl = event_ttl_s

    def new_context(self, row: RunRow, inp: RunInput, cancel: CancelSignal) -> RunContext:
        budget = RunBudget(self._limits)
        return RunContext(
            run_id=row.id,
            conversation_id=row.conversation_id,
            user_id=row.user_id,
            locale=inp.locale,
            request_id=inp.request_id,
            budget=budget,
            deadline=Deadline(self._limits.deadline_s),
            cancel=cancel,
            sink=self._sink,
            meter=CostMeter(row.user_id, budget, self._ledger),
            tool_token=inp.tool_token,
            location=parse_location(inp.location),
        )

    async def run(self, row: RunRow, inp: RunInput, cancel: CancelSignal) -> RunState:
        """The body of the run's asyncio task. Returns the terminal state it reached."""
        ctx = self.new_context(row, inp, cancel)
        state: RunState = "queued"
        with bind_context(
            request_id=inp.request_id, conversation_id=row.conversation_id, run_id=row.id
        ):
            watcher = asyncio.create_task(self._watch_cancel(ctx, asyncio.current_task()))
            try:
                started_at = _now()
                assistant_id = await self._store.mark_running(row.id, started_at)
                if assistant_id is None:
                    # Lost the race: cancelled or swept before it started. Nothing to run.
                    return "cancelled"
                assert_transition("queued", "running")
                state = "running"
                ctx = replace(ctx, assistant_message_id=assistant_id)  # deltas and parts name it
                await ctx.emit(
                    "run.started",
                    RunStartedPayload(
                        user_message_id=row.user_message_id,
                        assistant_message_id=assistant_id,
                        started_at=started_at,
                        deadline_at=row.deadline_at,
                        locale=inp.locale,
                    ),
                )
                outcome = await self._agent.run(ctx, inp.text, self._phase_hook(row.id))
                return await self._complete(ctx, row, state, outcome, started_at, assistant_id)
            except RunCancelled:
                return await self._finish_failure(ctx, row, state, "cancelled")
            except asyncio.CancelledError:
                # `cancel` set first means the user (or NestJS) asked; otherwise it is shutdown.
                reason: RunFailReason = "cancelled" if cancel.is_set else "service_shutdown"
                try:
                    async with asyncio.timeout(SHUTDOWN_WRITE_TIMEOUT_S):
                        await asyncio.shield(self._finish_failure(ctx, row, state, reason))
                finally:
                    watcher.cancel()
                raise
            except Exception:
                log.exception("run crashed", extra={"fields": {"event": "run.crash"}})
                return await self._finish_failure(ctx, row, state, "internal_error")
            finally:
                watcher.cancel()

    # ---- helpers ------------------------------------------------------------
    def _phase_hook(self, run_id: str) -> PhaseHook:
        async def hook(phase: AgentPhase, iteration: int) -> None:
            await self._store.set_phase(run_id, phase)

        return hook

    async def _watch_cancel(self, ctx: RunContext, task: asyncio.Task[object] | None) -> None:
        """A cancel set from another process (Redis key) still stops the run promptly."""
        if self._redis is None or task is None:
            return
        while True:
            await asyncio.sleep(CANCEL_POLL_S)
            if await ctx.cancel.poll():
                task.cancel()
                return

    def _data(
        self,
        ctx: RunContext,
        *,
        finished_at: datetime,
        assistant_status: AssistantStatus,
        failure_reason: str | None = None,
        limit_hit: str | None = None,
        parts: list[PartRecord] | None = None,
    ) -> FinishData:
        """Usage and cost for the terminal UPDATE: written for every run, whatever its end."""
        b = ctx.budget
        return FinishData(
            finished_at=finished_at,
            failure_reason=failure_reason,
            limit_hit=limit_hit or b.limit_hit,
            planning_iterations=b.iterations,
            tool_calls=b.tool_calls,
            input_tokens=b.input_tokens,
            output_tokens=b.output_tokens,
            cost_micros=b.cost_micros,
            model_route={
                "calls": b.route_log,
                "fallbackUsed": any(bool(c.get("fallback")) for c in b.route_log),
            },
            last_event_seq=b.last_event_seq + 1,  # the terminal event is emitted next
            assistant_status=assistant_status,
            parts=parts or [],
        )

    @staticmethod
    def _final_parts(outcome: AgentOutcome, assistant_id: str) -> list[UserPart]:
        """The parts to persist and announce, all on the assistant message, ordinals from 0."""
        parts = list(outcome.parts)
        if not parts and outcome.text:  # the generic Phase 2 loop returns text only
            parts = [
                TextPart(
                    part_id=str(uuid7()),
                    message_id=assistant_id,
                    ordinal=0,
                    created_at=_now(),
                    payload=TextPayload(text=outcome.text[:4000]),
                )
            ]
        for i, part in enumerate(parts):
            part.message_id = assistant_id
            part.ordinal = i
        return parts

    async def _complete(
        self,
        ctx: RunContext,
        row: RunRow,
        state: RunState,
        outcome: AgentOutcome,
        started_at: datetime,
        assistant_id: str,
    ) -> RunState:
        if outcome.outcome is None:
            return await self._finish_failure(
                ctx,
                row,
                state,
                outcome.fail_reason or "internal_error",
                limit_hit=outcome.limit_hit,
            )
        assert_transition(state, "completed")
        now = _now()
        parts = self._final_parts(outcome, assistant_id)
        data = self._data(
            ctx,
            finished_at=now,
            limit_hit=outcome.limit_hit,
            assistant_status="complete" if outcome.outcome != "partial_results" else "partial",
            parts=[to_record(p) for p in parts],
        )
        try:
            ok = await self._store.finish_run(row.id, state, "completed", data)
        except Exception:
            log.exception("persist failed", extra={"fields": {"event": "run.persist_failed"}})
            return await self._finish_failure(ctx, row, state, "persistence")
        if not ok:
            return "cancelled"  # lost to a cancel or a sweep: it already wrote the end state
        await self._log_cost(ctx, "completed", outcome.outcome)
        # Committed above, so a client never sees a part that history lacks (streaming 7).
        for part in parts:
            await ctx.emit("workspace.updated", UpsertPartOp(part=part))
        await ctx.emit(
            "run.completed",
            RunCompletedPayload(
                assistant_message_id=assistant_id,
                outcome=outcome.outcome,
                tool_calls=ctx.budget.tool_calls,
                duration_ms=int((now - started_at).total_seconds() * 1000),
                completed_at=now,
            ),
        )
        await self._close(row)
        return "completed"

    async def _finish_failure(
        self,
        ctx: RunContext,
        row: RunRow,
        state: RunState,
        reason: RunFailReason,
        *,
        limit_hit: str | None = None,
    ) -> RunState:
        new_state, retryable, error_key = FAIL_TABLE[reason]
        assert_transition(state, new_state)
        now = _now()
        error_parts: list[PartRecord] = []
        if new_state != "cancelled" and ctx.assistant_message_id:
            # History shows why the message is empty (streaming 6.9). A cancel adds none.
            error_part = ErrorPart(
                part_id=str(uuid7()),
                message_id=ctx.assistant_message_id,
                ordinal=0,
                created_at=now,
                payload=ErrorPayload(error_key=error_key, retryable=retryable),
            )
            error_parts = [to_record(error_part)]
        data = self._data(
            ctx,
            finished_at=now,
            failure_reason=reason,
            limit_hit=limit_hit,
            assistant_status="failed" if new_state == "failed" else "partial",
            parts=error_parts,
        )
        try:
            ok = await self._store.finish_run(row.id, state, new_state, data)
        except Exception:
            log.exception("persist failed", extra={"fields": {"event": "run.persist_failed"}})
            ok = False
        if not ok:
            return new_state
        await self._log_cost(ctx, new_state, None, reason)
        await ctx.emit(
            "run.failed",
            RunFailedPayload(
                state=new_state,
                reason=reason,
                error_key=error_key,
                retryable=retryable,
                has_partial_parts=False,
                failed_at=now,
            ),
        )
        await self._close(row)
        return new_state

    async def _log_cost(
        self, ctx: RunContext, state: str, outcome: str | None, reason: str | None = None
    ) -> None:
        """One structured line per finished run: what it cost and where the day stands, then the
        near-cap alert check. Never raises (cost monitoring must not fail a run). No user id,
        no message text, no location is logged."""
        b = ctx.budget
        fields: dict[str, object] = {
            "event": "ai.run.cost",
            "state": state,
            "outcome": outcome,
            "failureReason": reason,
            "costMicros": b.cost_micros,
            "inputTokens": b.input_tokens,
            "outputTokens": b.output_tokens,
            "toolCalls": b.tool_calls,
            "modelCalls": len(b.route_log),
        }
        snap = None
        if self._ledger is not None:
            try:
                snap = await self._ledger.snapshot(ctx.user_id)
                fields.update(
                    dayGlobalMicros=snap.global_micros,
                    dayGlobalCapMicros=snap.global_cap_micros,
                    dayGlobalPercent=snap.global_percent,
                    dayUserMicros=snap.user_micros,
                    dayUserCapMicros=snap.user_cap_micros,
                    dayUserPercent=snap.user_percent,
                )
            except Exception:
                fields["daySnapshot"] = "unavailable"
        log.info("run cost", extra={"fields": fields})
        if self._ledger is not None and snap is not None:
            await self._ledger.raise_alerts(ctx.user_id, snap)

    async def _close(self, row: RunRow) -> None:
        try:
            await self._sink.close(row.id, self._ttl)
        except Exception:
            log.warning("event close failed", extra={"fields": {"event": "sink.close_failed"}})

    @staticmethod
    def deadline_at(created_at: datetime, deadline_s: float) -> datetime:
        return created_at + timedelta(seconds=deadline_s)
