"""SQLAlchemy models for the `ai` tables Phase 2 needs (database-design.md section 6).

Phase 2 creates `conversations`, `messages`, `agent_runs` and `tool_executions`:
`agent_runs` has foreign keys to the first two, and `tool_executions` hangs off the run.
`message_parts`, `conversation_context`, `action_approvals` arrive with Phase 4.
The Alembic revision `0002_runtime_tables` is written by hand and must match this file
(`alembic check` in CI compares them).
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    TIMESTAMP,
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.ids import uuid7
from app.persistence.db import metadata

ACTIVE_STATES_SQL = "state IN ('queued','running','awaiting_approval')"


class Base(DeclarativeBase):
    metadata = metadata


def _ts() -> Mapped[datetime]:
    return mapped_column(TIMESTAMP(timezone=True), server_default=func.now(), nullable=False)


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint("status IN ('active','archived')", name="status"),
        CheckConstraint("title_source IN ('auto','user','model')", name="title_source"),
        CheckConstraint("title IS NULL OR char_length(title) BETWEEN 1 AND 80", name="title_len"),
        CheckConstraint("message_count >= 0", name="message_count"),
        Index(
            "ix_conversations_user_status_activity",
            "user_id",
            "status",
            text("last_message_at DESC"),
            text("id DESC"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid7)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str | None] = mapped_column(Text)
    title_source: Mapped[str] = mapped_column(Text, nullable=False, server_default="auto")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="active")
    created_at: Mapped[datetime] = _ts()
    updated_at: Mapped[datetime] = _ts()
    last_message_at: Mapped[datetime] = _ts()
    message_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint("role IN ('user','assistant')", name="role"),
        CheckConstraint("status IN ('complete','partial','failed')", name="status"),
        CheckConstraint("seq >= 1", name="seq"),
        Index("uq_messages_conversation_seq", "conversation_id", "seq", unique=True),
        Index("ix_messages_run_id", "run_id", postgresql_where=text("run_id IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid7)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.conversations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    run_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True))  # no FK (design 4.2)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="complete")
    created_at: Mapped[datetime] = _ts()


class AgentRun(Base):
    __tablename__ = "agent_runs"
    __table_args__ = (
        CheckConstraint(
            "state IN ('queued','running','awaiting_approval','completed','failed',"
            "'cancelled','interrupted')",
            name="state",
        ),
        CheckConstraint(
            "phase IS NULL OR phase IN ('understanding','retrieving_context','planning',"
            "'executing_tools','evaluating','responding')",
            name="phase",
        ),
        CheckConstraint(
            "limit_hit IS NULL OR "
            "limit_hit IN ('iterations','tool_calls','tokens','cost','deadline')",
            name="limit_hit",
        ),
        CheckConstraint(
            "(state IN ('completed','failed','cancelled','interrupted')) "
            "= (finished_at IS NOT NULL)",
            name="terminal_finished",
        ),
        CheckConstraint(
            "planning_iterations >= 0 AND tool_calls >= 0 AND input_tokens >= 0 "
            "AND output_tokens >= 0 AND cost_micros >= 0 AND last_event_seq >= 0",
            name="counters",
        ),
        Index("uq_agent_runs_user_idempotency", "user_id", "idempotency_key", unique=True),
        Index(
            "uq_agent_runs_one_active_per_conversation",
            "conversation_id",
            unique=True,
            postgresql_where=text(ACTIVE_STATES_SQL),
        ),
        Index("ix_agent_runs_user_active", "user_id", postgresql_where=text(ACTIVE_STATES_SQL)),
        Index("ix_agent_runs_active_sweep", "state", postgresql_where=text(ACTIVE_STATES_SQL)),
        Index("ix_agent_runs_conversation_created", "conversation_id", text("created_at DESC")),
        Index("ix_agent_runs_user_created", "user_id", text("created_at DESC")),
        Index("ix_agent_runs_user_message", "user_message_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.conversations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_message_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.messages.id", ondelete="CASCADE"), nullable=False
    )
    assistant_message_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("ai.messages.id", ondelete="SET NULL")
    )
    idempotency_key: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    request_hash: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, server_default="queued")
    phase: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = _ts()
    started_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    deadline_at: Mapped[datetime] = mapped_column(TIMESTAMP(timezone=True), nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(Text)
    limit_hit: Mapped[str | None] = mapped_column(Text)
    planning_iterations: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default="0"
    )
    tool_calls: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="0")
    input_tokens: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    output_tokens: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    cost_micros: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default="0")
    model_route: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    last_event_seq: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    request_id: Mapped[str | None] = mapped_column(Text)


class ToolExecution(Base):
    __tablename__ = "tool_executions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('started','succeeded','failed','timed_out','cancelled')", name="status"
        ),
        CheckConstraint("attempt >= 1", name="attempt"),
        CheckConstraint("iteration >= 1", name="iteration"),
        CheckConstraint("latency_ms IS NULL OR latency_ms >= 0", name="latency"),
        CheckConstraint("(status = 'started') = (finished_at IS NULL)", name="finished"),
        Index("uq_tool_executions_call_attempt", "run_id", "tool_call_id", "attempt", unique=True),
        Index("ix_tool_executions_tool_started", "tool_name", text("started_at DESC")),
    )

    id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True)
    run_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai.agent_runs.id", ondelete="CASCADE"), nullable=False
    )
    tool_call_id: Mapped[str] = mapped_column(Text, nullable=False)
    tool_name: Mapped[str] = mapped_column(Text, nullable=False)
    iteration: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    attempt: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="1")
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default="started")
    input: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    output_summary: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    error_code: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = _ts()
    finished_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
    latency_ms: Mapped[int | None] = mapped_column(Integer)
