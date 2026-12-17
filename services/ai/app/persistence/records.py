"""Plain records and errors shared by every run store (SQL and in-memory)."""

from __future__ import annotations

from dataclasses import dataclass, field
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
class ContextWrite:
    """What a run request tells `ai.conversation_context` (database-design.md 4.6).

    `lat` and `lng` are already rounded to 3 decimals (about 110 m)."""

    location_mode: Literal["none", "gps", "area"]
    locale: Literal["ar", "en"]
    area_slug: str | None = None
    lat: float | None = None
    lng: float | None = None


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
    text: str = ""  # the user's message: stored as its one `text` part
    context: ContextWrite | None = None


@dataclass(frozen=True)
class PartRecord:
    """One `ai.message_parts` row, payload already validated by the Pydantic part model."""

    id: str
    ordinal: int
    part_type: str
    schema_version: int
    visibility: Literal["user", "internal"]
    payload: dict[str, Any]
    created_at: datetime


@dataclass(frozen=True)
class MessageRecord:
    id: str
    seq: int
    role: Literal["user", "assistant"]
    status: AssistantStatus
    run_id: str | None
    created_at: datetime
    parts: list[PartRecord]


@dataclass(frozen=True)
class ConversationRow:
    id: str
    user_id: str
    title: str | None
    title_source: Literal["auto", "user", "model"]
    status: Literal["active", "archived"]
    created_at: datetime
    updated_at: datetime
    last_message_at: datetime
    message_count: int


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
    # Written in the same transaction as the state change (streaming-protocol.md 7: a part is
    # persisted before the event that announces it).
    parts: list[PartRecord] = field(default_factory=list)


@dataclass(frozen=True)
class SweptRun:
    run_id: str
    conversation_id: str
    user_id: str


class RunStore(Protocol):
    async def create_conversation(self, user_id: str, title: str | None = None) -> str: ...

    async def new_conversation(self, user_id: str, title: str | None = None) -> ConversationRow: ...

    async def get_conversation(
        self, user_id: str, conversation_id: str
    ) -> ConversationRow | None: ...

    async def list_conversations(
        self,
        user_id: str,
        status: str,
        after: tuple[datetime, str] | None,
        limit: int,
    ) -> list[ConversationRow]:
        """Newest activity first, keyset `(last_message_at, id) < after`. Returns up to `limit`
        rows; the caller asks for one more than it shows to know whether a next page exists."""
        ...

    async def update_conversation(
        self, user_id: str, conversation_id: str, title: str | None, status: str | None
    ) -> ConversationRow | None:
        """A rename sets `title_source = 'user'`. None when the conversation is not the user's."""
        ...

    async def list_messages(
        self, user_id: str, conversation_id: str, before_seq: int | None, limit: int
    ) -> tuple[list[MessageRecord], bool]:
        """A page of messages ending before `before_seq` (oldest first), with only the
        `visibility = 'user'` parts, and whether older messages exist."""
        ...

    async def message_seq(
        self, user_id: str, conversation_id: str, message_id: str
    ) -> int | None: ...

    async def active_run_ids(
        self, user_id: str, conversation_id: str | None = None
    ) -> list[str]: ...

    async def delete_conversation(self, user_id: str, conversation_id: str) -> list[str] | None:
        """Hard delete (cascade). Returns the ids of its runs (for the Redis keys), or None
        when the conversation is not the user's."""
        ...

    async def delete_user_data(self, user_id: str) -> list[str]:
        """Every conversation of the user, with everything under it. Returns the run ids."""
        ...

    async def clear_stale_locations(self, older_than: datetime) -> int:
        """Minimisation job (database-design.md 4.6): drop stored coordinates."""
        ...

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
