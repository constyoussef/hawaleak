"""`ai:user:<userId>:deleted` (database-design.md 9, step 5a).

Set when NestJS deletes an account. For 24 hours any request of that user is refused, so an
in-flight request cannot recreate data right after it was wiped. NestJS never mints an assertion
for a deleted user, so this is a second wall, not the first.
"""

from __future__ import annotations

import logging

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.errors import AiError

TOMBSTONE_TTL_S = 24 * 3600

log = logging.getLogger(__name__)


def tombstone_key(user_id: str) -> str:
    return f"ai:user:{user_id}:deleted"


async def set_tombstone(redis: Redis, user_id: str) -> None:
    await redis.set(tombstone_key(user_id), "1", ex=TOMBSTONE_TTL_S)


async def ensure_user_active(redis: Redis | None, user_id: str) -> None:
    """Raise 403 AI_USER_DELETED (internal code, NestJS maps it) for a tombstoned user.

    If Redis is down the check is skipped, like the replay check: `/readyz` fails then anyway."""
    if redis is None:
        return
    try:
        deleted = await redis.exists(tombstone_key(user_id))
    except RedisError:
        log.warning("tombstone check skipped: redis unavailable")
        return
    if deleted:
        raise AiError("AI_USER_DELETED", 403, "User data was deleted")
