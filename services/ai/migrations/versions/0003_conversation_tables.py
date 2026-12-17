"""message_parts, conversation_context, action_approvals

Phase 4 (conversations and streaming). Columns, constraints and indexes are exactly
database-design.md 4.3, 4.6 and 4.7. `action_approvals` is unused in v1; it exists so the
`awaiting_approval` state has a tested home.

Grants: none written here. `db/roles.sql` sets default privileges so `ai_app` gets
SELECT, INSERT, UPDATE and DELETE on every table `ai_migrator` creates, and nothing on `PUBLIC`
(database-design.md 10). The downgrade drops the three tables (their data goes with them), so it
is for dev only.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-17
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

PART_TYPES = (
    "'text','status','tool_call','tool_result','place_cards','product_cards','map',"
    "'comparison','action_proposal','clarification','notice','error'"
)


def _now() -> sa.TextClause:
    return sa.text("now()")


def upgrade() -> None:
    op.create_table(
        "message_parts",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("message_id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column("part_type", sa.Text(), nullable=False),
        sa.Column("schema_version", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("visibility", sa.Text(), server_default="user", nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=_now(), nullable=False),
        sa.CheckConstraint(f"part_type IN ({PART_TYPES})", name=op.f("ck_message_parts_part_type")),
        sa.CheckConstraint(
            "visibility IN ('user','internal')", name=op.f("ck_message_parts_visibility")
        ),
        sa.CheckConstraint(
            "part_type NOT IN ('tool_call','tool_result') OR visibility = 'internal'",
            name=op.f("ck_message_parts_internal_types"),
        ),
        sa.CheckConstraint("schema_version >= 1", name=op.f("ck_message_parts_schema_version")),
        sa.CheckConstraint(
            "jsonb_typeof(payload) = 'object'", name=op.f("ck_message_parts_payload_object")
        ),
        sa.CheckConstraint(
            "pg_column_size(payload) <= 262144", name=op.f("ck_message_parts_payload_size")
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["ai.conversations.id"],
            name=op.f("fk_message_parts_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["ai.messages.id"],
            name=op.f("fk_message_parts_message_id_messages"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_message_parts")),
        schema="ai",
    )
    op.create_index(
        "ix_message_parts_conversation_id",
        "message_parts",
        ["conversation_id"],
        unique=False,
        schema="ai",
    )
    op.create_index(
        "uq_message_parts_message_ordinal",
        "message_parts",
        ["message_id", "ordinal"],
        unique=True,
        schema="ai",
    )

    op.create_table(
        "conversation_context",
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("location_mode", sa.Text(), server_default="none", nullable=False),
        sa.Column("area_slug", sa.Text(), nullable=True),
        sa.Column("lat", sa.Numeric(precision=7, scale=3), nullable=True),
        sa.Column("lng", sa.Numeric(precision=7, scale=3), nullable=True),
        sa.Column("location_updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("locale", sa.Text(), server_default="ar", nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("summary_upto_message_seq", sa.Integer(), server_default="0", nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=_now(), nullable=False),
        sa.Column("schema_version", sa.SmallInteger(), server_default="1", nullable=False),
        sa.CheckConstraint(
            "location_mode IN ('none','gps','area')", name=op.f("ck_conversation_context_mode")
        ),
        sa.CheckConstraint("locale IN ('ar','en')", name=op.f("ck_conversation_context_locale")),
        sa.CheckConstraint(
            "(location_mode = 'gps') = (lat IS NOT NULL AND lng IS NOT NULL)",
            name=op.f("ck_conversation_context_gps"),
        ),
        sa.CheckConstraint(
            "(location_mode = 'area') = (area_slug IS NOT NULL)",
            name=op.f("ck_conversation_context_area"),
        ),
        sa.CheckConstraint(
            "lat IS NULL OR (lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180)",
            name=op.f("ck_conversation_context_range"),
        ),
        sa.CheckConstraint(
            "area_slug IS NULL OR area_slug ~ '^[a-z][a-z0-9-]{1,39}$'",
            name=op.f("ck_conversation_context_area_slug"),
        ),
        sa.CheckConstraint(
            "summary_upto_message_seq >= 0", name=op.f("ck_conversation_context_summary_seq")
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["ai.conversations.id"],
            name=op.f("fk_conversation_context_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("conversation_id", name=op.f("pk_conversation_context")),
        schema="ai",
    )

    op.create_table(
        "action_approvals",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("run_id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("action_type", sa.Text(), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("status", sa.Text(), server_default="pending", nullable=False),
        sa.Column("expires_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("decided_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("result", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=_now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending','approved','rejected','expired','executed','failed')",
            name=op.f("ck_action_approvals_status"),
        ),
        sa.CheckConstraint(
            "jsonb_typeof(payload) = 'object'", name=op.f("ck_action_approvals_payload_object")
        ),
        sa.CheckConstraint(
            "status <> 'pending' OR decided_at IS NULL", name=op.f("ck_action_approvals_decided")
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["ai.conversations.id"],
            name=op.f("fk_action_approvals_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["run_id"],
            ["ai.agent_runs.id"],
            name=op.f("fk_action_approvals_run_id_agent_runs"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_action_approvals")),
        schema="ai",
    )
    op.create_index(
        "ix_action_approvals_conversation",
        "action_approvals",
        ["conversation_id"],
        unique=False,
        schema="ai",
    )
    op.create_index(
        "ix_action_approvals_pending_expiry",
        "action_approvals",
        ["expires_at"],
        unique=False,
        schema="ai",
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_index(
        "ix_action_approvals_run", "action_approvals", ["run_id"], unique=False, schema="ai"
    )


def downgrade() -> None:
    op.drop_index("ix_action_approvals_run", table_name="action_approvals", schema="ai")
    op.drop_index(
        "ix_action_approvals_pending_expiry",
        table_name="action_approvals",
        schema="ai",
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.drop_index("ix_action_approvals_conversation", table_name="action_approvals", schema="ai")
    op.drop_table("action_approvals", schema="ai")
    op.drop_table("conversation_context", schema="ai")
    op.drop_index("uq_message_parts_message_ordinal", table_name="message_parts", schema="ai")
    op.drop_index("ix_message_parts_conversation_id", table_name="message_parts", schema="ai")
    op.drop_table("message_parts", schema="ai")
