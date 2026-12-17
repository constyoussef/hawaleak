"""In-memory `RunStore`: same contract as the SQL store, for tests and local runs.

The contract test suite runs against both, so behaviour that matters (unique idempotency key,
one active run per conversation, compare-and-set state changes, sweep) cannot drift.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime

from app.contracts.runs import ACTIVE_STATES, TERMINAL_STATES, AgentPhase, RunState
from app.core.ids import uuid7
from app.persistence.records import (
    ConversationBusy,
    ConversationMissing,
    DuplicateIdempotencyKey,
    FinishData,
    NewRun,
    RunRow,
    SweptRun,
)
from app.tools.executor import ToolExecutionRecord


class MemoryRunStore:
    def __init__(self) -> None:
        self.conversations: dict[str, str] = {}  # id -> user_id
        self.runs: dict[str, RunRow] = {}
        self.assistant_status: dict[str, str] = {}  # assistant message id -> status
        self.tools: list[ToolExecutionRecord] = []

    async def create_conversation(self, user_id: str, title: str | None = None) -> str:
        cid = str(uuid7())
        self.conversations[cid] = user_id
        return cid

    async def conversation_exists(self, user_id: str, conversation_id: str) -> bool:
        return self.conversations.get(conversation_id) == user_id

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
        if self.conversations.get(new.conversation_id) != new.user_id:
            raise ConversationMissing
        if await self.find_by_idempotency(new.user_id, new.idempotency_key):
            raise DuplicateIdempotencyKey
        if await self.conversation_has_active_run(new.user_id, new.conversation_id):
            raise ConversationBusy
        row = RunRow(
            id=new.run_id,
            conversation_id=new.conversation_id,
            user_id=new.user_id,
            user_message_id=str(uuid7()),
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
