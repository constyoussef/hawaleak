"""RunManager: admission, idempotency, the task registry, cancel, startup sweep, shutdown.

Spec sections 6.2 (admission order), 7 (lifecycle), 7.1 (idempotency), 8 (sweep, shutdown).
Runs are asyncio tasks owned by the manager, not by the request that started them. One worker
process by design (spec section 9): the registry and the instance limit are in process.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import redis.asyncio as aioredis

from app.contracts.events import FAIL_TABLE, RunFailedPayload
from app.contracts.location import AreaLocation, GpsLocation, parse_location
from app.contracts.runs import RunState
from app.core.auth import Principal
from app.core.budget import BudgetLedger, DailyBudgetExceeded
from app.core.cancel import CancelSignal, cancel_key, request_cancel
from app.core.errors import AiError
from app.core.events import EventSink
from app.core.limits import RunLimits
from app.core.tombstone import ensure_user_active
from app.persistence.records import (
    ContextWrite,
    ConversationBusy,
    ConversationMissing,
    DuplicateIdempotencyKey,
    NewRun,
    RunRow,
    RunStore,
)
from app.persistence.redis_store import ActiveCounters, events_key, seq_key
from app.runtime.executor import RunExecutor, RunInput
from app.runtime.idempotency import request_hash
from app.runtime.states import is_terminal

log = logging.getLogger(__name__)

SLOT_WAIT_S = 5.0  # spec 6.2 step 6: a short wait for an instance slot, then 429
SLOT_POLL_S = 0.05
ACTIVE_TTL_MARGIN_S = 60  # ai:active:<userId> TTL = deadline + 60 s
SHUTDOWN_GRACE_S = 3.0
DELETE_WAIT_S = 5.0  # database-design.md 9: wait up to 5 s for cancelled runs to turn terminal
COORD_DECIMALS = 3  # about 110 m (database-design.md 4.6)


@dataclass(frozen=True)
class StartRunRequest:
    run_id: str  # uuidv7 minted by NestJS (it is in the tool token)
    text: str
    location: dict[str, Any] | None
    tool_token: str = ""
    tool_token_exp: int | None = None


@dataclass(frozen=True)
class StartedRun:
    run: RunRow
    existing: bool  # True: an idempotent replay; no second run was created


@dataclass
class _Handle:
    task: asyncio.Task[RunState]
    cancel: CancelSignal
    user_id: str
    conversation_id: str


class RunManager:
    def __init__(
        self,
        store: RunStore,
        executor: RunExecutor,
        sink: EventSink,
        counters: ActiveCounters,
        ledger: BudgetLedger | None,
        redis: aioredis.Redis | None,
        limits: RunLimits,
        *,
        max_active_per_user: int = 2,
        max_active: int = 20,
        event_ttl_s: int = 900,
    ) -> None:
        self._store = store
        self._executor = executor
        self._sink = sink
        self._counters = counters
        self._ledger = ledger
        self._redis = redis
        self._limits = limits
        self._max_user = max_active_per_user
        self._max_active = max_active
        self._ttl = event_ttl_s
        self._tasks: dict[str, _Handle] = {}
        self.accepting = True

    @property
    def store(self) -> RunStore:
        return self._store

    @property
    def active_count(self) -> int:
        return len(self._tasks)

    # ---- start ----------------------------------------------------------------
    async def start(
        self, principal: Principal, conversation_id: str, req: StartRunRequest, idempotency_key: str
    ) -> StartedRun:
        if not self.accepting:
            raise AiError("service_stopping", 503, "Service is stopping")
        try:
            key = str(uuid.UUID(idempotency_key))
            uuid.UUID(req.run_id)
            uuid.UUID(conversation_id)
        except ValueError:
            raise AiError("AI_INVALID_REQUEST", 422, "Invalid request") from None
        user = principal.user_id
        await ensure_user_active(self._redis, user)
        digest = request_hash(text=req.text, location=req.location, conversation_id=conversation_id)

        # 1. Idempotency lookup.
        existing = await self._store.find_by_idempotency(user, key)
        if existing is not None:
            return self._replay(existing, digest)
        # 2. The conversation exists for this user (another user's row is a 404).
        if not await self._store.conversation_exists(user, conversation_id):
            raise AiError("AI_CONVERSATION_NOT_FOUND", 404, "Conversation not found")
        # 3. Daily message count and daily cost.
        if self._ledger is not None:
            try:
                await self._ledger.count_message(user)
                await self._ledger.check_admission(user)
            except DailyBudgetExceeded as err:
                if err.scope == "messages":
                    raise AiError("AI_RATE_LIMITED", 429, "Too many messages today") from None
                raise AiError("AI_BUDGET_EXCEEDED", 429, "Daily limit reached") from None
        # 4. The conversation has no active run.
        if await self._store.conversation_has_active_run(user, conversation_id):
            raise AiError("AI_RUN_ACTIVE", 409, "The conversation already has an active run")
        # 5. Per-user active counter.
        if not await self._counters.acquire(user, self._max_user):
            raise AiError("AI_TOO_MANY_ACTIVE_RUNS", 429, "Too many active runs")
        scheduled = False
        try:
            # 6. Instance slot: a short wait, then 429.
            await self._wait_for_slot()
            new = self._new_run(principal, conversation_id, req, key, digest)
            try:
                row = await self._store.create_queued_run(new)
            except DuplicateIdempotencyKey:
                found = await self._store.find_by_idempotency(user, key)
                if found is None:
                    raise
                return self._replay(found, digest)  # a concurrent duplicate won the insert
            except ConversationBusy:
                raise AiError(
                    "AI_RUN_ACTIVE", 409, "The conversation already has an active run"
                ) from None
            except ConversationMissing:
                raise AiError("AI_CONVERSATION_NOT_FOUND", 404, "Conversation not found") from None
            self._schedule(row, principal, req)
            scheduled = True
        finally:
            if not scheduled:
                await self._counters.release(user)
        await asyncio.sleep(0)  # let the task start before the caller continues
        return StartedRun(run=row, existing=False)

    def _new_run(
        self,
        principal: Principal,
        conversation_id: str,
        req: StartRunRequest,
        key: str,
        digest: str,
    ) -> NewRun:
        now = datetime.now(UTC)
        return NewRun(
            run_id=req.run_id,
            conversation_id=conversation_id,
            user_id=principal.user_id,
            idempotency_key=key,
            request_hash=digest,
            request_id=principal.request_id,
            created_at=now,
            deadline_at=now + timedelta(seconds=self._limits.deadline_s),
            text=req.text,
            context=self._context(principal, req),
        )

    @staticmethod
    def _context(principal: Principal, req: StartRunRequest) -> ContextWrite:
        """What `conversation_context` keeps of the location: the mode, an area slug, or a point
        rounded to 3 decimals. The precise fix lives in memory for the run only (ADR-071)."""
        loc = parse_location(req.location)
        if isinstance(loc, GpsLocation):
            return ContextWrite(
                "gps",
                principal.locale,
                lat=round(loc.lat, COORD_DECIMALS),
                lng=round(loc.lng, COORD_DECIMALS),
            )
        if isinstance(loc, AreaLocation):
            return ContextWrite("area", principal.locale, area_slug=loc.area_slug)
        return ContextWrite("none", principal.locale)

    @staticmethod
    def _replay(existing: RunRow, digest: str) -> StartedRun:
        if existing.request_hash != digest:
            raise AiError(
                "AI_IDEMPOTENCY_CONFLICT", 409, "Idempotency key reused with another body"
            )
        return StartedRun(run=existing, existing=True)

    async def _wait_for_slot(self) -> None:
        waited = 0.0
        while self.active_count >= self._max_active:
            if waited >= SLOT_WAIT_S:
                raise AiError("AI_TOO_MANY_ACTIVE_RUNS", 429, "Too many active runs")
            await asyncio.sleep(SLOT_POLL_S)
            waited += SLOT_POLL_S

    def _schedule(self, row: RunRow, principal: Principal, req: StartRunRequest) -> None:
        cancel = CancelSignal(row.id, self._redis)
        inp = RunInput(
            text=req.text,
            locale=principal.locale,
            request_id=principal.request_id,
            tool_token=req.tool_token,
            location=req.location,
        )

        async def body() -> RunState:
            try:
                return await self._executor.run(row, inp, cancel)
            finally:
                self._tasks.pop(row.id, None)
                try:
                    await self._counters.release(row.user_id)
                except Exception:
                    log.warning(
                        "counter release failed", extra={"fields": {"event": "run.release"}}
                    )

        task = asyncio.create_task(body(), name=f"run:{row.id}")
        self._tasks[row.id] = _Handle(
            task=task, cancel=cancel, user_id=row.user_id, conversation_id=row.conversation_id
        )

    # ---- read and cancel ------------------------------------------------------------
    async def get(self, principal: Principal, run_id: str) -> RunRow:
        try:
            run_id = str(uuid.UUID(run_id))
        except ValueError:
            raise AiError("AI_RUN_NOT_FOUND", 404, "Run not found") from None
        row = await self._store.get_run(principal.user_id, run_id)
        if row is None:
            raise AiError("AI_RUN_NOT_FOUND", 404, "Run not found")
        return row

    async def cancel(self, principal: Principal, run_id: str) -> RunRow:
        row = await self.get(principal, run_id)
        if is_terminal(row.state):
            raise AiError("AI_RUN_NOT_CANCELLABLE", 409, "Run already finished")
        if self._redis is not None:
            await request_cancel(self._redis, run_id)  # also reaches another process
        handle = self._tasks.get(run_id)
        if handle is not None and handle.user_id == principal.user_id:
            handle.cancel.set()  # before task.cancel(): tells "cancelled" from "shutdown"
            handle.task.cancel()
        return row

    async def cancel_active(
        self, user_id: str, conversation_id: str | None = None, wait_s: float = DELETE_WAIT_S
    ) -> None:
        """Cancel the user's active runs (one conversation, or all) and wait for them to end.

        Used before a delete: a run that is still writing would recreate what was just removed.
        """
        for run_id in await self._store.active_run_ids(user_id, conversation_id):
            if self._redis is not None:
                await request_cancel(self._redis, run_id)
            handle = self._tasks.get(run_id)
            if handle is not None and handle.user_id == user_id:
                handle.cancel.set()
                handle.task.cancel()
        waiting = [
            h.task
            for h in self._tasks.values()
            if h.user_id == user_id
            and (conversation_id is None or h.conversation_id == conversation_id)
        ]
        if waiting:
            await asyncio.wait(waiting, timeout=wait_s)

    async def purge_run_keys(self, run_ids: list[str]) -> None:
        """Delete the Redis keys of runs whose rows were deleted (stream, seq, cancel flag)."""
        if self._redis is None or not run_ids:
            return
        keys = [k for r in run_ids for k in (events_key(r), seq_key(r), cancel_key(r))]
        await self._redis.delete(*keys)

    # ---- sweep and shutdown ---------------------------------------------------------
    async def sweep_stale(self) -> int:
        """Spec 8.1: every non-terminal run at startup was lost with the previous process."""
        swept = await self._store.sweep_stale(datetime.now(UTC))
        for run in swept:
            try:
                if self._redis is None or await self._redis.exists(events_key(run.run_id)):
                    state, retryable, key = FAIL_TABLE["service_restart"]
                    await self._sink.emit(
                        run.run_id,
                        run.conversation_id,
                        "run.failed",
                        RunFailedPayload(
                            state=state,
                            reason="service_restart",
                            error_key=key,
                            retryable=retryable,
                            has_partial_parts=False,
                            failed_at=datetime.now(UTC),
                        ),
                    )
                    await self._sink.close(run.run_id, self._ttl)
            except Exception:
                log.warning("sweep event failed", extra={"fields": {"event": "sweep.event"}})
        await self._counters.reset({r.user_id for r in swept})
        log.info("startup sweep", extra={"fields": {"event": "sweep.done", "count": len(swept)}})
        return len(swept)

    async def shutdown(self, deadline_s: float) -> None:
        """Spec 8.2: stop admitting, let runs finish, then cancel what is left (interrupted)."""
        self.accepting = False
        tasks = [h.task for h in self._tasks.values()]
        if not tasks:
            return
        _, pending = await asyncio.wait(tasks, timeout=deadline_s)
        for task in pending:
            task.cancel()  # `cancel` signal not set: the executor writes service_shutdown
        if pending:
            await asyncio.wait(pending, timeout=SHUTDOWN_GRACE_S)

    async def wait_idle(self) -> None:
        """Test helper: wait for every run task to end."""
        while self._tasks:
            await asyncio.gather(
                *[h.task for h in list(self._tasks.values())], return_exceptions=True
            )
