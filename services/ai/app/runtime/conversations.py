"""Conversation use cases: create, list, read, rename, delete, and the user-data wipe.

Thin on purpose: ownership is the store's `user_id` filter (another user's id is a plain
"not found"), and the Redis side of a delete goes through the run manager.
"""

from __future__ import annotations

import base64
import binascii
import json
import logging
import uuid
from datetime import datetime

import redis.asyncio as aioredis

from app.contracts.conversations import (
    ConversationDetail,
    ConversationOut,
    ConversationPage,
    MessageOut,
    PatchConversationIn,
)
from app.core.errors import AiError
from app.core.tombstone import set_tombstone
from app.persistence.parts import from_record
from app.persistence.records import ConversationRow, RunStore
from app.runtime.orchestrator import RunManager

log = logging.getLogger(__name__)

NOT_FOUND = ("AI_CONVERSATION_NOT_FOUND", 404, "Conversation not found")
DEFAULT_PAGE = 20
MAX_PAGE = 50
DEFAULT_MESSAGES = 30
MAX_MESSAGES = 100


def encode_cursor(at: datetime, conversation_id: str) -> str:
    """Opaque base64url of `{"a": last_message_at, "i": id}` (database-design.md 4.1)."""
    raw = json.dumps({"a": at.isoformat(), "i": conversation_id}, separators=(",", ":"))
    return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def decode_cursor(cursor: str) -> tuple[datetime, str]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        body = json.loads(raw)
        at = datetime.fromisoformat(body["a"])
        cid = str(uuid.UUID(body["i"]))
    except (ValueError, KeyError, TypeError, binascii.Error):
        raise AiError("AI_CURSOR_INVALID", 400, "Invalid cursor") from None
    if at.tzinfo is None:
        raise AiError("AI_CURSOR_INVALID", 400, "Invalid cursor")
    return at, cid


def conversation_out(row: ConversationRow) -> ConversationOut:
    return ConversationOut(
        id=row.id,
        title=row.title,
        title_source=row.title_source,
        status=row.status,
        created_at=row.created_at,
        updated_at=row.updated_at,
        last_message_at=row.last_message_at,
        message_count=row.message_count,
    )


def parse_uuid(value: str) -> str:
    """A malformed id can never match a row: it is the same "not found" as a foreign one."""
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise AiError(*NOT_FOUND) from None


class ConversationService:
    def __init__(self, store: RunStore, manager: RunManager, redis: aioredis.Redis | None) -> None:
        self._store = store
        self._manager = manager
        self._redis = redis

    async def create(self, user_id: str, title: str | None) -> ConversationOut:
        return conversation_out(await self._store.new_conversation(user_id, title))

    async def list_page(
        self, user_id: str, status: str, cursor: str | None, limit: int
    ) -> ConversationPage:
        after = decode_cursor(cursor) if cursor else None
        rows = await self._store.list_conversations(user_id, status, after, limit + 1)
        page = rows[:limit]
        more = len(rows) > limit
        return ConversationPage(
            items=[conversation_out(r) for r in page],
            next_cursor=encode_cursor(page[-1].last_message_at, page[-1].id) if more else None,
        )

    async def get(
        self, user_id: str, conversation_id: str, before_message_id: str | None, limit: int
    ) -> ConversationDetail:
        cid = parse_uuid(conversation_id)
        row = await self._store.get_conversation(user_id, cid)
        if row is None:
            raise AiError(*NOT_FOUND)
        before_seq: int | None = None
        if before_message_id is not None:
            try:
                bid = str(uuid.UUID(before_message_id))
            except ValueError:
                raise AiError("AI_CURSOR_INVALID", 400, "Invalid cursor") from None
            before_seq = await self._store.message_seq(user_id, cid, bid)
            if before_seq is None:
                raise AiError("AI_CURSOR_INVALID", 400, "Invalid cursor")
        records, more = await self._store.list_messages(user_id, cid, before_seq, limit)
        messages = [
            MessageOut(
                id=m.id,
                seq=m.seq,
                role=m.role,
                status=m.status,
                run_id=m.run_id,
                created_at=m.created_at,
                parts=[p for r in m.parts if (p := from_record(r, m.id)) is not None],
            )
            for m in records
        ]
        return ConversationDetail(
            conversation=conversation_out(row), messages=messages, has_more_before=more
        )

    async def patch(
        self, user_id: str, conversation_id: str, body: PatchConversationIn
    ) -> ConversationOut:
        cid = parse_uuid(conversation_id)
        row = await self._store.update_conversation(user_id, cid, body.title, body.status)
        if row is None:
            raise AiError(*NOT_FOUND)
        return conversation_out(row)

    async def delete(self, user_id: str, conversation_id: str) -> None:
        """Cancel its active run first, then delete (spec 6.2), then drop the run's Redis keys."""
        cid = parse_uuid(conversation_id)
        if await self._store.get_conversation(user_id, cid) is None:
            raise AiError(*NOT_FOUND)
        await self._manager.cancel_active(user_id, cid)
        run_ids = await self._store.delete_conversation(user_id, cid)
        if run_ids is None:
            raise AiError(*NOT_FOUND)
        await self._manager.purge_run_keys(run_ids)

    async def delete_user_data(self, user_id: str, *, account_deleted: bool) -> None:
        """database-design.md 9 step 5, in order. Idempotent: nothing left is still a success."""
        if account_deleted and self._redis is not None:
            await set_tombstone(self._redis, user_id)  # (a) refuse in-flight requests
        await self._manager.cancel_active(user_id)  # (b)
        run_ids = await self._store.delete_user_data(user_id)  # (c) + (d)
        await self._manager.purge_run_keys(run_ids)  # (e)
        if self._redis is not None:
            await self._redis.delete(f"ai:active:{user_id}")
            if account_deleted:
                # Cost counters are the user's data only once the account is gone. A delete-all
                # keeps them, or deleting everything would reset the daily cost cap.
                await self._purge_user_counters(self._redis, user_id)
        log.info(
            "user data deleted",
            extra={
                "fields": {
                    "event": "user.data_deleted",
                    "runs": len(run_ids),
                    "accountDeleted": account_deleted,
                }
            },
        )

    @staticmethod
    async def _purge_user_counters(redis: aioredis.Redis, user_id: str) -> None:
        for pattern in (f"ai:budget:{user_id}:*", f"ai:msgs:{user_id}:*", f"ai:dup:{user_id}:*"):
            keys = [k async for k in redis.scan_iter(match=pattern, count=100)]
            if keys:
                await redis.delete(*keys)
