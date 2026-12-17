"""uuidv7 ids, generated in Python (database-design.md 6). Time-sortable."""

from __future__ import annotations

import uuid

from uuid_utils.compat import uuid7 as _uuid7


def uuid7() -> uuid.UUID:
    return _uuid7()
