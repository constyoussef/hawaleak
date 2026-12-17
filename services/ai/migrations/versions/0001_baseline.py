"""baseline: schema `ai` and its version table

Phase 1 creates no tables (they arrive in Phase 4, `0002_...`). The schema itself is
created by `db/roles.sql` (owned by ai_migrator) or, on a throwaway database, by
`migrations/env.py`. This revision only labels it and proves that the role running
Alembic owns it, so a wrongly-privileged run fails here, not in Phase 4.

Revision ID: 0001
Revises:
Create Date: 2026-12-16
"""

from __future__ import annotations

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # COMMENT needs ownership of the schema.
    op.execute("COMMENT ON SCHEMA ai IS 'Hawaleak AI service. Managed by Alembic (services/ai).'")
    # The default privileges give ai_app DML on every new table; the version table is the
    # exception. The service must never be able to change what revision the schema is at.
    op.execute(
        "DO $$ BEGIN "
        "IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_app') THEN "
        "REVOKE ALL ON ai.alembic_version FROM ai_app; "
        "END IF; END $$"
    )


def downgrade() -> None:
    # The schema and its roles belong to roles.sql, so downgrade leaves them in place.
    op.execute("COMMENT ON SCHEMA ai IS NULL")
