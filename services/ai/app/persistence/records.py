"""Plain records and errors shared by every run store (SQL and in-memory)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal, Protocol

from app.contracts.runs import AgentPhase, RunState
from app.tools.executor import ToolExecutionRecord

AssistantStatus = Literal["complete", "partial", "failed"]


class DuplicateIdempotencyKey(Exception):
    """(user_id, idempotency_key) already exists: look the run up instead."""


class ConversationBusy(Exception):
    """The conversation already has a queued, running or awaiting run (AI_RUN_ACTIVE)."""


class ConversationMissing(Exception):
    """No such conversation for this user (AI_CONVERSATION_NOT_FOUND)."""


@dataclass(frozen=True)
class NewRun:
    run_id: str
    conversation_id: str
    user_id: str
    idempotency_key: str
    request_hash: str
    request_id: str | None
    created_at: datetime
    deadline_at: datetime


@dataclass(frozen=True)
class RunRow:
    id: str
    conversation_id: str
    user_id: str
    user_message_id: str
    assistant_message_id: str | None
    idempotency_key: str
    request_hash: str
    state: RunState
    phase: AgentPhase | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    deadline_at: datetime
    failure_reason: str | None
    limit_hit: str | None
    planning_iterations: int
    tool_calls: int
    input_tokens: int
    output_tokens: int
    cost_micros: int
    model_route: dict[str, Any] | None
    last_event_seq: int
    request_id: str | None


@dataclass(frozen=True)
class FinishData:
    """Everything written in the single terminal UPDATE of a run."""

    finished_at: datetime
    failure_reason: str | None = None
    limit_hit: str | None = None
    planning_iterations: int = 0
    tool_calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    cost_micros: int = 0
    model_route: dict[str, Any] | None = None
    last_event_seq: int = 0
    assistant_status: AssistantStatus = "partial"


@dataclass(frozen=True)
class SweptRun:
    run_id: str
    conversation_id: str
    user_id: str


class RunStore(Protocol):
    async def create_conversation(self, user_id: str, title: str | None = None) -> str: ...

    async def conversation_exists(self, user_id: str, conversation_id: str) -> bool: ...

    async def find_by_idempotency(self, user_id: str, key: str) -> RunRow | None: ...

    async def conversation_has_active_run(self, user_id: str, conversation_id: str) -> bool: ...

    async def create_queued_run(self, new: NewRun) -> RunRow:
        """Insert the user message and the `queued` run in one transaction.

        Raises DuplicateIdempotencyKey, ConversationBusy or ConversationMissing."""
        ...

    async def mark_running(self, run_id: str, started_at: datetime) -> str | None:
        """CAS queued -> running; creates the assistant message (status partial).
        Returns its id, or None if the run was no longer queued."""
        ...

    async def set_phase(self, run_id: str, phase: AgentPhase) -> None: ...

    async def finish_run(
        self, run_id: str, expected: RunState, new_state: RunState, data: FinishData
    ) -> bool:
        """One `UPDATE ... WHERE id AND state = expected`. False if it lost the race."""
        ...

    async def get_run(self, user_id: str, run_id: str) -> RunRow | None: ...

    async def sweep_stale(self, finished_at: datetime) -> list[SweptRun]:
        """Startup sweep: every non-terminal run becomes `interrupted` (service_restart)."""
        ...

    async def record_tool_execution(self, record: ToolExecutionRecord) -> None: ...

    async def list_tool_executions(self, run_id: str) -> list[ToolExecutionRecord]: ...
