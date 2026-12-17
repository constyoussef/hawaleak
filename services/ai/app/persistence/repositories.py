"""SQLAlchemy `RunStore` over the `ai` schema (ai_app role: DML only).

Every method opens a short session and closes it: no connection is held while a run waits for
a model or a tool (database-design.md 6, 8). Every read by id also filters by `user_id`.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, cast

from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.contracts.runs import RunState
from app.core.ids import uuid7
from app.persistence.models import AgentRun, Conversation, Message, ToolExecution
from app.persistence.records import (
    ConversationBusy,
    ConversationMissing,
    DuplicateIdempotencyKey,
    FinishData,
    NewRun,
    RunRow,
    SweptRun,
)
from app.tools.executor import ExecStatus, ToolExecutionRecord

_ACTIVE = ("queued", "running", "awaiting_approval")


def _row(r: AgentRun) -> RunRow:
    return RunRow(
        id=str(r.id),
        conversation_id=str(r.conversation_id),
        user_id=r.user_id,
        user_message_id=str(r.user_message_id),
        assistant_message_id=str(r.assistant_message_id) if r.assistant_message_id else None,
        idempotency_key=str(r.idempotency_key),
        request_hash=r.request_hash,
        state=cast(RunState, r.state),
        phase=cast(Any, r.phase),
        created_at=r.created_at,
        started_at=r.started_at,
        finished_at=r.finished_at,
        deadline_at=r.deadline_at,
        failure_reason=r.failure_reason,
        limit_hit=r.limit_hit,
        planning_iterations=r.planning_iterations,
        tool_calls=r.tool_calls,
        input_tokens=r.input_tokens,
        output_tokens=r.output_tokens,
        cost_micros=r.cost_micros,
        model_route=r.model_route,
        last_event_seq=r.last_event_seq,
        request_id=r.request_id,
    )


class SqlRunStore:
    def __init__(self, sessions: async_sessionmaker[AsyncSession]) -> None:
        self._sessions = sessions

    async def create_conversation(self, user_id: str, title: str | None = None) -> str:
        async with self._sessions() as s, s.begin():
            conv = Conversation(user_id=user_id, title=title)
            s.add(conv)
            await s.flush()
            return str(conv.id)

    async def conversation_exists(self, user_id: str, conversation_id: str) -> bool:
        async with self._sessions() as s:
            found = await s.scalar(
                select(Conversation.id).where(
                    Conversation.id == uuid.UUID(conversation_id), Conversation.user_id == user_id
                )
            )
            return found is not None

    async def find_by_idempotency(self, user_id: str, key: str) -> RunRow | None:
        async with self._sessions() as s:
            run = await s.scalar(
                select(AgentRun).where(
                    AgentRun.user_id == user_id, AgentRun.idempotency_key == uuid.UUID(key)
                )
            )
            return _row(run) if run else None

    async def conversation_has_active_run(self, user_id: str, conversation_id: str) -> bool:
        async with self._sessions() as s:
            found = await s.scalar(
                select(AgentRun.id).where(
                    AgentRun.conversation_id == uuid.UUID(conversation_id),
                    AgentRun.user_id == user_id,
                    AgentRun.state.in_(_ACTIVE),
                )
            )
            return found is not None

    async def _next_seq(self, s: AsyncSession, user_id: str, conversation_id: uuid.UUID) -> int:
        """database-design.md 4.2: the conversation row lock allocates a gapless `seq`."""
        seq = await s.scalar(
            update(Conversation)
            .where(Conversation.id == conversation_id, Conversation.user_id == user_id)
            .values(
                message_count=Conversation.message_count + 1,
                last_message_at=text("now()"),
                updated_at=text("now()"),
            )
            .returning(Conversation.message_count)
        )
        if seq is None:
            raise ConversationMissing
        return int(seq)

    async def create_queued_run(self, new: NewRun) -> RunRow:
        conv_id = uuid.UUID(new.conversation_id)
        try:
            async with self._sessions() as s, s.begin():
                seq = await self._next_seq(s, new.user_id, conv_id)
                msg = Message(
                    conversation_id=conv_id,
                    user_id=new.user_id,
                    role="user",
                    run_id=uuid.UUID(new.run_id),
                    seq=seq,
                    status="complete",
                )
                s.add(msg)
                await s.flush()
                run = AgentRun(
                    id=uuid.UUID(new.run_id),
                    conversation_id=conv_id,
                    user_id=new.user_id,
                    user_message_id=msg.id,
                    idempotency_key=uuid.UUID(new.idempotency_key),
                    request_hash=new.request_hash,
                    state="queued",
                    created_at=new.created_at,
                    deadline_at=new.deadline_at,
                    request_id=new.request_id,
                )
                s.add(run)
                await s.flush()
                await s.refresh(run)
                return _row(run)
        except IntegrityError as err:
            detail = str(err.orig)
            if "uq_agent_runs_user_idempotency" in detail:
                raise DuplicateIdempotencyKey from err
            if "uq_agent_runs_one_active_per_conversation" in detail:
                # Postgres names one violated index even when two are. A replay of the same
                # key is a duplicate (return that run), not a busy conversation.
                if await self.find_by_idempotency(new.user_id, new.idempotency_key):
                    raise DuplicateIdempotencyKey from err
                raise ConversationBusy from err
            raise

    async def mark_running(self, run_id: str, started_at: datetime) -> str | None:
        rid = uuid.UUID(run_id)
        async with self._sessions() as s, s.begin():
            run = await s.scalar(select(AgentRun).where(AgentRun.id == rid).with_for_update())
            if run is None or run.state != "queued":
                return None
            seq = await self._next_seq(s, run.user_id, run.conversation_id)
            msg = Message(
                id=uuid7(),
                conversation_id=run.conversation_id,
                user_id=run.user_id,
                role="assistant",
                run_id=rid,
                seq=seq,
                status="partial",
            )
            s.add(msg)
            await s.flush()
            run.state = "running"
            run.started_at = started_at
            run.assistant_message_id = msg.id
            return str(msg.id)

    async def set_phase(self, run_id: str, phase: str) -> None:
        async with self._sessions() as s, s.begin():
            await s.execute(
                update(AgentRun)
                .where(AgentRun.id == uuid.UUID(run_id), AgentRun.state.in_(_ACTIVE))
                .values(phase=phase)
            )

    async def finish_run(
        self, run_id: str, expected: RunState, new_state: RunState, data: FinishData
    ) -> bool:
        rid = uuid.UUID(run_id)
        async with self._sessions() as s, s.begin():
            result = await s.execute(
                update(AgentRun)
                .where(AgentRun.id == rid, AgentRun.state == expected)
                .values(
                    state=new_state,
                    finished_at=data.finished_at,
                    failure_reason=data.failure_reason,
                    limit_hit=data.limit_hit,
                    planning_iterations=data.planning_iterations,
                    tool_calls=data.tool_calls,
                    input_tokens=data.input_tokens,
                    output_tokens=data.output_tokens,
                    cost_micros=data.cost_micros,
                    model_route=data.model_route,
                    last_event_seq=data.last_event_seq,
                )
                .returning(AgentRun.assistant_message_id)
            )
            row = result.first()
            if row is None:
                return False
            if row[0] is not None:
                await s.execute(
                    update(Message).where(Message.id == row[0]).values(status=data.assistant_status)
                )
            return True

    async def get_run(self, user_id: str, run_id: str) -> RunRow | None:
        async with self._sessions() as s:
            run = await s.scalar(
                select(AgentRun).where(
                    AgentRun.id == uuid.UUID(run_id), AgentRun.user_id == user_id
                )
            )
            return _row(run) if run else None

    async def sweep_stale(self, finished_at: datetime) -> list[SweptRun]:
        async with self._sessions() as s, s.begin():
            result = await s.execute(
                update(AgentRun)
                .where(AgentRun.state.in_(_ACTIVE))
                .values(
                    state="interrupted", finished_at=finished_at, failure_reason="service_restart"
                )
                .returning(AgentRun.id, AgentRun.conversation_id, AgentRun.user_id)
            )
            return [SweptRun(str(r[0]), str(r[1]), r[2]) for r in result.all()]

    async def record_tool_execution(self, record: ToolExecutionRecord) -> None:
        async with self._sessions() as s, s.begin():
            s.add(
                ToolExecution(
                    id=uuid.UUID(record.id),
                    run_id=uuid.UUID(record.run_id),
                    tool_call_id=record.tool_call_id,
                    tool_name=record.tool_name,
                    iteration=record.iteration,
                    attempt=record.attempt,
                    status=record.status,
                    input=record.input,
                    output_summary=record.output_summary,
                    error_code=record.error_code,
                    started_at=record.started_at,
                    finished_at=record.finished_at,
                    latency_ms=record.latency_ms,
                )
            )

    async def list_tool_executions(self, run_id: str) -> list[ToolExecutionRecord]:
        async with self._sessions() as s:
            rows = (
                await s.scalars(
                    select(ToolExecution)
                    .where(ToolExecution.run_id == uuid.UUID(run_id))
                    .order_by(ToolExecution.started_at, ToolExecution.attempt)
                )
            ).all()
            return [
                ToolExecutionRecord(
                    id=str(t.id),
                    run_id=str(t.run_id),
                    tool_call_id=t.tool_call_id,
                    tool_name=t.tool_name,
                    iteration=t.iteration,
                    attempt=t.attempt,
                    status=cast(ExecStatus, t.status),
                    input=t.input,
                    output_summary=t.output_summary,
                    error_code=t.error_code,
                    started_at=t.started_at,
                    finished_at=t.finished_at or t.started_at,
                    latency_ms=t.latency_ms or 0,
                )
                for t in rows
            ]
