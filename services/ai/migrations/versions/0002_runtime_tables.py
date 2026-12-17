"""runtime tables: conversations, messages, agent_runs, tool_executions

Phase 2 (runtime and providers) needs `agent_runs` (usage and cost per run) and
`tool_executions`. `agent_runs` has foreign keys to `conversations` and `messages`, so those two
are created now, exactly as in database-design.md 4.1, 4.2, 4.4 and 4.5. `message_parts`,
`conversation_context` and `action_approvals` arrive with Phase 4.

Grants: none written here. `db/roles.sql` sets default privileges so `ai_app` gets
SELECT, INSERT, UPDATE and DELETE on every table `ai_migrator` creates, and nothing on
`PUBLIC` (database-design.md 10). The downgrade drops the four tables, so it is for dev only.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-16
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "conversations",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("title_source", sa.Text(), server_default="auto", nullable=False),
        sa.Column("status", sa.Text(), server_default="active", nullable=False),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "last_message_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("message_count", sa.Integer(), server_default="0", nullable=False),
        sa.CheckConstraint("status IN ('active','archived')", name=op.f("ck_conversations_status")),
        sa.CheckConstraint(
            "title_source IN ('auto','user','model')", name=op.f("ck_conversations_title_source")
        ),
        sa.CheckConstraint("message_count >= 0", name=op.f("ck_conversations_message_count")),
        sa.CheckConstraint(
            "title IS NULL OR char_length(title) BETWEEN 1 AND 80",
            name=op.f("ck_conversations_title_len"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_conversations")),
        schema="ai",
    )
    op.create_index(
        "ix_conversations_user_status_activity",
        "conversations",
        [
            "user_id",
            "status",
            sa.literal_column("last_message_at DESC"),
            sa.literal_column("id DESC"),
        ],
        unique=False,
        schema="ai",
    )
    op.create_table(
        "messages",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("run_id", sa.UUID(), nullable=True),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("status", sa.Text(), server_default="complete", nullable=False),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("role IN ('user','assistant')", name=op.f("ck_messages_role")),
        sa.CheckConstraint(
            "status IN ('complete','partial','failed')", name=op.f("ck_messages_status")
        ),
        sa.CheckConstraint("seq >= 1", name=op.f("ck_messages_seq")),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["ai.conversations.id"],
            name=op.f("fk_messages_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_messages")),
        schema="ai",
    )
    op.create_index(
        "ix_messages_run_id",
        "messages",
        ["run_id"],
        unique=False,
        schema="ai",
        postgresql_where=sa.text("run_id IS NOT NULL"),
    )
    op.create_index(
        "uq_messages_conversation_seq",
        "messages",
        ["conversation_id", "seq"],
        unique=True,
        schema="ai",
    )
    op.create_table(
        "agent_runs",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("user_message_id", sa.UUID(), nullable=False),
        sa.Column("assistant_message_id", sa.UUID(), nullable=True),
        sa.Column("idempotency_key", sa.UUID(), nullable=False),
        sa.Column("request_hash", sa.Text(), nullable=False),
        sa.Column("state", sa.Text(), server_default="queued", nullable=False),
        sa.Column("phase", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("started_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("finished_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("deadline_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("failure_reason", sa.Text(), nullable=True),
        sa.Column("limit_hit", sa.Text(), nullable=True),
        sa.Column("planning_iterations", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("tool_calls", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("input_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("output_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("cost_micros", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("model_route", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("last_event_seq", sa.Integer(), server_default="0", nullable=False),
        sa.Column("request_id", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "(state IN ('completed','failed','cancelled','interrupted')) = (finished_at IS NOT NULL)",
            name=op.f("ck_agent_runs_terminal_finished"),
        ),
        sa.CheckConstraint(
            "limit_hit IS NULL OR limit_hit IN ('iterations','tool_calls','tokens','cost','deadline')",
            name=op.f("ck_agent_runs_limit_hit"),
        ),
        sa.CheckConstraint(
            "phase IS NULL OR phase IN ('understanding','retrieving_context','planning','executing_tools','evaluating','responding')",
            name=op.f("ck_agent_runs_phase"),
        ),
        sa.CheckConstraint(
            "state IN ('queued','running','awaiting_approval','completed','failed','cancelled','interrupted')",
            name=op.f("ck_agent_runs_state"),
        ),
        sa.CheckConstraint(
            "planning_iterations >= 0 AND tool_calls >= 0 AND input_tokens >= 0 AND output_tokens >= 0 AND cost_micros >= 0 AND last_event_seq >= 0",
            name=op.f("ck_agent_runs_counters"),
        ),
        sa.ForeignKeyConstraint(
            ["assistant_message_id"],
            ["ai.messages.id"],
            name=op.f("fk_agent_runs_assistant_message_id_messages"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["ai.conversations.id"],
            name=op.f("fk_agent_runs_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_message_id"],
            ["ai.messages.id"],
            name=op.f("fk_agent_runs_user_message_id_messages"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_agent_runs")),
        schema="ai",
    )
    op.create_index(
        "ix_agent_runs_active_sweep",
        "agent_runs",
        ["state"],
        unique=False,
        schema="ai",
        postgresql_where=sa.text("state IN ('queued','running','awaiting_approval')"),
    )
    op.create_index(
        "ix_agent_runs_conversation_created",
        "agent_runs",
        ["conversation_id", sa.literal_column("created_at DESC")],
        unique=False,
        schema="ai",
    )
    op.create_index(
        "ix_agent_runs_user_active",
        "agent_runs",
        ["user_id"],
        unique=False,
        schema="ai",
        postgresql_where=sa.text("state IN ('queued','running','awaiting_approval')"),
    )
    op.create_index(
        "ix_agent_runs_user_created",
        "agent_runs",
        ["user_id", sa.literal_column("created_at DESC")],
        unique=False,
        schema="ai",
    )
    op.create_index(
        "ix_agent_runs_user_message", "agent_runs", ["user_message_id"], unique=False, schema="ai"
    )
    op.create_index(
        "uq_agent_runs_one_active_per_conversation",
        "agent_runs",
        ["conversation_id"],
        unique=True,
        schema="ai",
        postgresql_where=sa.text("state IN ('queued','running','awaiting_approval')"),
    )
    op.create_index(
        "uq_agent_runs_user_idempotency",
        "agent_runs",
        ["user_id", "idempotency_key"],
        unique=True,
        schema="ai",
    )
    op.create_table(
        "tool_executions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("run_id", sa.UUID(), nullable=False),
        sa.Column("tool_call_id", sa.Text(), nullable=False),
        sa.Column("tool_name", sa.Text(), nullable=False),
        sa.Column("iteration", sa.SmallInteger(), nullable=False),
        sa.Column("attempt", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("status", sa.Text(), server_default="started", nullable=False),
        sa.Column("input", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("output_summary", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("error_code", sa.Text(), nullable=True),
        sa.Column(
            "started_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("finished_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("latency_ms", sa.Integer(), nullable=True),
        sa.CheckConstraint(
            "(status = 'started') = (finished_at IS NULL)", name=op.f("ck_tool_executions_finished")
        ),
        sa.CheckConstraint(
            "status IN ('started','succeeded','failed','timed_out','cancelled')",
            name=op.f("ck_tool_executions_status"),
        ),
        sa.CheckConstraint("attempt >= 1", name=op.f("ck_tool_executions_attempt")),
        sa.CheckConstraint("iteration >= 1", name=op.f("ck_tool_executions_iteration")),
        sa.CheckConstraint(
            "latency_ms IS NULL OR latency_ms >= 0", name=op.f("ck_tool_executions_latency")
        ),
        sa.ForeignKeyConstraint(
            ["run_id"],
            ["ai.agent_runs.id"],
            name=op.f("fk_tool_executions_run_id_agent_runs"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tool_executions")),
        schema="ai",
    )
    op.create_index(
        "ix_tool_executions_tool_started",
        "tool_executions",
        ["tool_name", sa.literal_column("started_at DESC")],
        unique=False,
        schema="ai",
    )
    op.create_index(
        "uq_tool_executions_call_attempt",
        "tool_executions",
        ["run_id", "tool_call_id", "attempt"],
        unique=True,
        schema="ai",
    )


def downgrade() -> None:
    op.drop_index("uq_tool_executions_call_attempt", table_name="tool_executions", schema="ai")
    op.drop_index("ix_tool_executions_tool_started", table_name="tool_executions", schema="ai")
    op.drop_table("tool_executions", schema="ai")
    op.drop_index("uq_agent_runs_user_idempotency", table_name="agent_runs", schema="ai")
    op.drop_index(
        "uq_agent_runs_one_active_per_conversation",
        table_name="agent_runs",
        schema="ai",
        postgresql_where=sa.text("state IN ('queued','running','awaiting_approval')"),
    )
    op.drop_index("ix_agent_runs_user_message", table_name="agent_runs", schema="ai")
    op.drop_index("ix_agent_runs_user_created", table_name="agent_runs", schema="ai")
    op.drop_index(
        "ix_agent_runs_user_active",
        table_name="agent_runs",
        schema="ai",
        postgresql_where=sa.text("state IN ('queued','running','awaiting_approval')"),
    )
    op.drop_index("ix_agent_runs_conversation_created", table_name="agent_runs", schema="ai")
    op.drop_index(
        "ix_agent_runs_active_sweep",
        table_name="agent_runs",
        schema="ai",
        postgresql_where=sa.text("state IN ('queued','running','awaiting_approval')"),
    )
    op.drop_table("agent_runs", schema="ai")
    op.drop_index("uq_messages_conversation_seq", table_name="messages", schema="ai")
    op.drop_index(
        "ix_messages_run_id",
        table_name="messages",
        schema="ai",
        postgresql_where=sa.text("run_id IS NOT NULL"),
    )
    op.drop_table("messages", schema="ai")
    op.drop_index("ix_conversations_user_status_activity", table_name="conversations", schema="ai")
    op.drop_table("conversations", schema="ai")
