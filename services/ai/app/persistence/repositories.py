"""SQLAlchemy `RunStore` over the `ai` schema (ai_app role: DML only).

Every method opens a short session and closes it: no connection is held while a run waits for
a model or a tool (database-design.md 6, 8). Every read by id also filters by `user_id`.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, cast

from sqlalchemy import delete, select, text, tuple_, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.contracts.runs import RunState
from app.core.ids import uuid7
from app.persistence.models import (
    AgentRun,
    Conversation,
    ConversationContext,
    Message,
    MessagePart,
    ToolExecution,
)
from app.persistence.records import (
    AssistantStatus,
    ContextWrite,
    ConversationBusy,
    ConversationMissing,
    ConversationRow,
    DuplicateIdempotencyKey,
    FinishData,
    MessageRecord,
    NewRun,
    PartRecord,
    RunRow,
    SweptRun,
)
from app.runtime.titles import derive_title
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


def _conversation(c: Conversation) -> ConversationRow:
    return ConversationRow(
        id=str(c.id),
        user_id=c.user_id,
        title=c.title,
        title_source=cast(Any, c.title_source),
        status=cast(Any, c.status),
        created_at=c.created_at,
        updated_at=c.updated_at,
        last_message_at=c.last_message_at,
        message_count=c.message_count,
    )


def _part(p: MessagePart) -> PartRecord:
    return PartRecord(
        id=str(p.id),
        ordinal=p.ordinal,
        part_type=p.part_type,
        schema_version=p.schema_version,
        visibility=cast(Any, p.visibility),
        payload=p.payload,
        created_at=p.created_at,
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

    async def new_conversation(self, user_id: str, title: str | None = None) -> ConversationRow:
        async with self._sessions() as s, s.begin():
            conv = Conversation(
                user_id=user_id, title=title, title_source="user" if title else "auto"
            )
            s.add(conv)
            await s.flush()
            await s.refresh(conv)
            return _conversation(conv)

    async def get_conversation(self, user_id: str, conversation_id: str) -> ConversationRow | None:
        async with self._sessions() as s:
            conv = await s.scalar(
                select(Conversation).where(
                    Conversation.id == uuid.UUID(conversation_id), Conversation.user_id == user_id
                )
            )
            return _conversation(conv) if conv else None

    async def list_conversations(
        self, user_id: str, status: str, after: tuple[datetime, str] | None, limit: int
    ) -> list[ConversationRow]:
        query = select(Conversation).where(
            Conversation.user_id == user_id, Conversation.status == status
        )
        if after is not None:
            query = query.where(
                tuple_(Conversation.last_message_at, Conversation.id)
                < tuple_(after[0], uuid.UUID(after[1]))
            )
        query = query.order_by(Conversation.last_message_at.desc(), Conversation.id.desc()).limit(
            limit
        )
        async with self._sessions() as s:
            return [_conversation(c) for c in (await s.scalars(query)).all()]

    async def update_conversation(
        self, user_id: str, conversation_id: str, title: str | None, status: str | None
    ) -> ConversationRow | None:
        values: dict[str, Any] = {"updated_at": text("now()")}
        if title is not None:
            values.update(title=title, title_source="user")
        if status is not None:
            values.update(status=status)
        async with self._sessions() as s, s.begin():
            conv = await s.scalar(
                update(Conversation)
                .where(
                    Conversation.id == uuid.UUID(conversation_id), Conversation.user_id == user_id
                )
                .values(**values)
                .returning(Conversation)
            )
            return _conversation(conv) if conv else None

    async def list_messages(
        self, user_id: str, conversation_id: str, before_seq: int | None, limit: int
    ) -> tuple[list[MessageRecord], bool]:
        cid = uuid.UUID(conversation_id)
        query = select(Message).where(Message.conversation_id == cid, Message.user_id == user_id)
        if before_seq is not None:
            query = query.where(Message.seq < before_seq)
        async with self._sessions() as s:
            found = list(
                (await s.scalars(query.order_by(Message.seq.desc()).limit(limit + 1))).all()
            )
            more = len(found) > limit
            page = list(reversed(found[:limit]))
            parts_by_message: dict[uuid.UUID, list[PartRecord]] = {m.id: [] for m in page}
            if page:
                parts = await s.scalars(
                    select(MessagePart)
                    .where(
                        MessagePart.message_id.in_([m.id for m in page]),
                        MessagePart.visibility == "user",
                    )
                    .order_by(MessagePart.message_id, MessagePart.ordinal)
                )
                for p in parts:
                    parts_by_message[p.message_id].append(_part(p))
            records = [
                MessageRecord(
                    id=str(m.id),
                    seq=m.seq,
                    role=cast(Any, m.role),
                    status=cast(AssistantStatus, m.status),
                    run_id=str(m.run_id) if m.run_id else None,
                    created_at=m.created_at,
                    parts=parts_by_message[m.id],
                )
                for m in page
            ]
            return records, more

    async def message_seq(self, user_id: str, conversation_id: str, message_id: str) -> int | None:
        async with self._sessions() as s:
            return await s.scalar(
                select(Message.seq).where(
                    Message.id == uuid.UUID(message_id),
                    Message.conversation_id == uuid.UUID(conversation_id),
                    Message.user_id == user_id,
                )
            )

    async def active_run_ids(self, user_id: str, conversation_id: str | None = None) -> list[str]:
        query = select(AgentRun.id).where(AgentRun.user_id == user_id, AgentRun.state.in_(_ACTIVE))
        if conversation_id is not None:
            query = query.where(AgentRun.conversation_id == uuid.UUID(conversation_id))
        async with self._sessions() as s:
            return [str(r) for r in (await s.scalars(query)).all()]

    async def delete_conversation(self, user_id: str, conversation_id: str) -> list[str] | None:
        cid = uuid.UUID(conversation_id)
        async with self._sessions() as s, s.begin():
            run_ids = [
                str(r)
                for r in (
                    await s.scalars(
                        select(AgentRun.id).where(
                            AgentRun.conversation_id == cid, AgentRun.user_id == user_id
                        )
                    )
                ).all()
            ]
            deleted = await s.scalar(
                delete(Conversation)
                .where(Conversation.id == cid, Conversation.user_id == user_id)
                .returning(Conversation.id)
            )
            return run_ids if deleted is not None else None

    async def delete_user_data(self, user_id: str) -> list[str]:
        async with self._sessions() as s, s.begin():
            run_ids = [
                str(r)
                for r in (
                    await s.scalars(select(AgentRun.id).where(AgentRun.user_id == user_id))
                ).all()
            ]
            await s.execute(delete(Conversation).where(Conversation.user_id == user_id))
            return run_ids

    async def clear_stale_locations(self, older_than: datetime) -> int:
        async with self._sessions() as s, s.begin():
            result = await s.execute(
                update(ConversationContext)
                .where(
                    ConversationContext.location_mode == "gps",
                    ConversationContext.location_updated_at < older_than,
                )
                .values(location_mode="none", lat=None, lng=None, location_updated_at=None)
            )
            return int(result.rowcount or 0)  # type: ignore[attr-defined]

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
                if new.text:
                    s.add(
                        MessagePart(
                            message_id=msg.id,
                            conversation_id=conv_id,
                            user_id=new.user_id,
                            ordinal=0,
                            part_type="text",
                            schema_version=1,
                            visibility="user",
                            payload={"text": new.text},
                        )
                    )
                    title = derive_title(new.text)
                    if title:  # "the first words of the first message" (spec 7, step 11)
                        await s.execute(
                            update(Conversation)
                            .where(
                                Conversation.id == conv_id,
                                Conversation.title.is_(None),
                                Conversation.title_source == "auto",
                            )
                            .values(title=title)
                        )
                if new.context is not None:
                    await self._write_context(s, new, new.context)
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

    @staticmethod
    async def _write_context(s: AsyncSession, new: NewRun, ctx: ContextWrite) -> None:
        values: dict[str, Any] = {
            "conversation_id": uuid.UUID(new.conversation_id),
            "user_id": new.user_id,
            "location_mode": ctx.location_mode,
            "area_slug": ctx.area_slug,
            "lat": ctx.lat,
            "lng": ctx.lng,
            "location_updated_at": text("now()") if ctx.location_mode != "none" else None,
            "locale": ctx.locale,
            "updated_at": text("now()"),
        }
        stmt = pg_insert(ConversationContext).values(**values)
        await s.execute(
            stmt.on_conflict_do_update(
                index_elements=[ConversationContext.conversation_id],
                set_={k: v for k, v in values.items() if k not in ("conversation_id", "user_id")},
            )
        )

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
                .returning(
                    AgentRun.assistant_message_id, AgentRun.conversation_id, AgentRun.user_id
                )
            )
            row = result.first()
            if row is None:
                return False
            if row[0] is not None:
                await s.execute(
                    update(Message).where(Message.id == row[0]).values(status=data.assistant_status)
                )
                for p in data.parts:
                    s.add(
                        MessagePart(
                            id=uuid.UUID(p.id),
                            message_id=row[0],
                            conversation_id=row[1],
                            user_id=row[2],
                            ordinal=p.ordinal,
                            part_type=p.part_type,
                            schema_version=p.schema_version,
                            visibility=p.visibility,
                            payload=p.payload,
                            created_at=p.created_at,
                        )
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
