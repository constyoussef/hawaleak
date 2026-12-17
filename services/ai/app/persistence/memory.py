"""In-memory `RunStore`: same contract as the SQL store, for tests and local runs.

The contract test suite runs against both, so behaviour that matters (unique idempotency key,
one active run per conversation, compare-and-set state changes, sweep) cannot drift.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import UTC, datetime

from app.contracts.runs import ACTIVE_STATES, TERMINAL_STATES, AgentPhase, RunState
from app.core.ids import uuid7
from app.persistence.records import (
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
from app.tools.executor import ToolExecutionRecord


@dataclass
class _Context:
    write: ContextWrite
    location_updated_at: datetime | None


@dataclass
class _Message:
    record: MessageRecord
    conversation_id: str
    user_id: str
    parts: list[PartRecord] = field(default_factory=list)


class MemoryRunStore:
    def __init__(self) -> None:
        self.conversation_rows: dict[str, ConversationRow] = {}
        self.runs: dict[str, RunRow] = {}
        self.assistant_status: dict[str, str] = {}  # assistant message id -> status
        self.messages: dict[str, _Message] = {}
        self.contexts: dict[str, _Context] = {}
        self.tools: list[ToolExecutionRecord] = []

    @property
    def conversations(self) -> dict[str, str]:
        """conversation id -> user id."""
        return {cid: c.user_id for cid, c in self.conversation_rows.items()}

    async def create_conversation(self, user_id: str, title: str | None = None) -> str:
        return (await self.new_conversation(user_id, title)).id

    async def new_conversation(self, user_id: str, title: str | None = None) -> ConversationRow:
        now = utcnow()
        row = ConversationRow(
            id=str(uuid7()),
            user_id=user_id,
            title=title,
            title_source="user" if title else "auto",
            status="active",
            created_at=now,
            updated_at=now,
            last_message_at=now,
            message_count=0,
        )
        self.conversation_rows[row.id] = row
        return row

    async def get_conversation(self, user_id: str, conversation_id: str) -> ConversationRow | None:
        row = self.conversation_rows.get(conversation_id)
        return row if row is not None and row.user_id == user_id else None

    async def list_conversations(
        self, user_id: str, status: str, after: tuple[datetime, str] | None, limit: int
    ) -> list[ConversationRow]:
        rows = [
            c
            for c in self.conversation_rows.values()
            if c.user_id == user_id and c.status == status
        ]
        rows.sort(key=lambda c: (c.last_message_at, c.id), reverse=True)
        if after is not None:
            rows = [c for c in rows if (c.last_message_at, c.id) < after]
        return rows[:limit]

    async def update_conversation(
        self, user_id: str, conversation_id: str, title: str | None, status: str | None
    ) -> ConversationRow | None:
        row = await self.get_conversation(user_id, conversation_id)
        if row is None:
            return None
        changes: dict[str, object] = {"updated_at": utcnow()}
        if title is not None:
            changes.update(title=title, title_source="user")
        if status is not None:
            changes.update(status=status)
        updated = replace(row, **changes)  # type: ignore[arg-type]
        self.conversation_rows[conversation_id] = updated
        return updated

    def _next_seq(self, conversation_id: str) -> int:
        row = self.conversation_rows[conversation_id]
        now = utcnow()
        self.conversation_rows[conversation_id] = replace(
            row, message_count=row.message_count + 1, last_message_at=now, updated_at=now
        )
        return row.message_count + 1

    async def list_messages(
        self, user_id: str, conversation_id: str, before_seq: int | None, limit: int
    ) -> tuple[list[MessageRecord], bool]:
        found = sorted(
            (
                m
                for m in self.messages.values()
                if m.conversation_id == conversation_id
                and m.user_id == user_id
                and (before_seq is None or m.record.seq < before_seq)
            ),
            key=lambda m: m.record.seq,
            reverse=True,
        )
        page = list(reversed(found[:limit]))
        out = [
            replace(
                m.record,
                parts=sorted(
                    (p for p in m.parts if p.visibility == "user"), key=lambda p: p.ordinal
                ),
            )
            for m in page
        ]
        return out, len(found) > limit

    async def message_seq(self, user_id: str, conversation_id: str, message_id: str) -> int | None:
        m = self.messages.get(message_id)
        if m is None or m.conversation_id != conversation_id or m.user_id != user_id:
            return None
        return m.record.seq

    async def active_run_ids(self, user_id: str, conversation_id: str | None = None) -> list[str]:
        return [
            r.id
            for r in self.runs.values()
            if r.user_id == user_id
            and r.state in ACTIVE_STATES
            and (conversation_id is None or r.conversation_id == conversation_id)
        ]

    def _drop_conversation(self, conversation_id: str) -> list[str]:
        run_ids = [r.id for r in self.runs.values() if r.conversation_id == conversation_id]
        for rid in run_ids:
            del self.runs[rid]
        for mid in [m for m, x in self.messages.items() if x.conversation_id == conversation_id]:
            del self.messages[mid]
        self.contexts.pop(conversation_id, None)
        del self.conversation_rows[conversation_id]
        return run_ids

    async def delete_conversation(self, user_id: str, conversation_id: str) -> list[str] | None:
        if await self.get_conversation(user_id, conversation_id) is None:
            return None
        return self._drop_conversation(conversation_id)

    async def delete_user_data(self, user_id: str) -> list[str]:
        run_ids: list[str] = []
        for cid in [c.id for c in self.conversation_rows.values() if c.user_id == user_id]:
            run_ids.extend(self._drop_conversation(cid))
        return run_ids

    async def clear_stale_locations(self, older_than: datetime) -> int:
        n = 0
        for cid, ctx in self.contexts.items():
            if (
                ctx.write.location_mode == "gps"
                and ctx.location_updated_at is not None
                and ctx.location_updated_at < older_than
            ):
                self.contexts[cid] = _Context(
                    ContextWrite(location_mode="none", locale=ctx.write.locale), None
                )
                n += 1
        return n

    async def conversation_exists(self, user_id: str, conversation_id: str) -> bool:
        return await self.get_conversation(user_id, conversation_id) is not None

    async def find_by_idempotency(self, user_id: str, key: str) -> RunRow | None:
        for run in self.runs.values():
            if run.user_id == user_id and run.idempotency_key == key:
                return run
        return None

    async def conversation_has_active_run(self, user_id: str, conversation_id: str) -> bool:
        return any(
            r.conversation_id == conversation_id
            and r.user_id == user_id
            and r.state in ACTIVE_STATES
            for r in self.runs.values()
        )

    async def create_queued_run(self, new: NewRun) -> RunRow:
        conv = self.conversation_rows.get(new.conversation_id)
        if conv is None or conv.user_id != new.user_id:
            raise ConversationMissing
        if await self.find_by_idempotency(new.user_id, new.idempotency_key):
            raise DuplicateIdempotencyKey
        if await self.conversation_has_active_run(new.user_id, new.conversation_id):
            raise ConversationBusy
        message_id = str(uuid7())
        now = utcnow()
        user_parts = (
            [
                PartRecord(
                    id=str(uuid7()),
                    ordinal=0,
                    part_type="text",
                    schema_version=1,
                    visibility="user",
                    payload={"text": new.text},
                    created_at=now,
                )
            ]
            if new.text
            else []
        )
        self.messages[message_id] = _Message(
            MessageRecord(
                id=message_id,
                seq=self._next_seq(new.conversation_id),
                role="user",
                status="complete",
                run_id=new.run_id,
                created_at=now,
                parts=[],
            ),
            new.conversation_id,
            new.user_id,
            user_parts,
        )
        title = derive_title(new.text) if new.text else None
        current = self.conversation_rows[new.conversation_id]
        if title and current.title is None and current.title_source == "auto":
            self.conversation_rows[new.conversation_id] = replace(current, title=title)
        if new.context is not None:
            self.contexts[new.conversation_id] = _Context(
                new.context, now if new.context.location_mode != "none" else None
            )
        row = RunRow(
            id=new.run_id,
            conversation_id=new.conversation_id,
            user_id=new.user_id,
            user_message_id=message_id,
            assistant_message_id=None,
            idempotency_key=new.idempotency_key,
            request_hash=new.request_hash,
            state="queued",
            phase=None,
            created_at=new.created_at,
            started_at=None,
            finished_at=None,
            deadline_at=new.deadline_at,
            failure_reason=None,
            limit_hit=None,
            planning_iterations=0,
            tool_calls=0,
            input_tokens=0,
            output_tokens=0,
            cost_micros=0,
            model_route=None,
            last_event_seq=0,
            request_id=new.request_id,
        )
        self.runs[new.run_id] = row
        return row

    async def mark_running(self, run_id: str, started_at: datetime) -> str | None:
        run = self.runs.get(run_id)
        if run is None or run.state != "queued":
            return None
        message_id = str(uuid7())
        self.assistant_status[message_id] = "partial"
        self.messages[message_id] = _Message(
            MessageRecord(
                id=message_id,
                seq=self._next_seq(run.conversation_id),
                role="assistant",
                status="partial",
                run_id=run_id,
                created_at=utcnow(),
                parts=[],
            ),
            run.conversation_id,
            run.user_id,
        )
        self.runs[run_id] = replace(
            run, state="running", started_at=started_at, assistant_message_id=message_id
        )
        return message_id

    async def set_phase(self, run_id: str, phase: AgentPhase) -> None:
        run = self.runs[run_id]
        if run.state not in TERMINAL_STATES:
            self.runs[run_id] = replace(run, phase=phase)

    async def finish_run(
        self, run_id: str, expected: RunState, new_state: RunState, data: FinishData
    ) -> bool:
        run = self.runs.get(run_id)
        if run is None or run.state != expected:
            return False
        self.runs[run_id] = replace(
            run,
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
        if run.assistant_message_id:
            self.assistant_status[run.assistant_message_id] = data.assistant_status
            msg = self.messages[run.assistant_message_id]
            msg.record = replace(msg.record, status=data.assistant_status)
            msg.parts.extend(data.parts)
        return True

    async def get_run(self, user_id: str, run_id: str) -> RunRow | None:
        run = self.runs.get(run_id)
        return run if run is not None and run.user_id == user_id else None

    async def sweep_stale(self, finished_at: datetime) -> list[SweptRun]:
        swept: list[SweptRun] = []
        for run in list(self.runs.values()):
            if run.state in ACTIVE_STATES:
                self.runs[run.id] = replace(
                    run,
                    state="interrupted",
                    finished_at=finished_at,
                    failure_reason="service_restart",
                )
                swept.append(SweptRun(run.id, run.conversation_id, run.user_id))
        return swept

    async def record_tool_execution(self, record: ToolExecutionRecord) -> None:
        self.tools.append(record)

    async def list_tool_executions(self, run_id: str) -> list[ToolExecutionRecord]:
        return [t for t in self.tools if t.run_id == run_id]


def utcnow() -> datetime:
    return datetime.now(UTC)
