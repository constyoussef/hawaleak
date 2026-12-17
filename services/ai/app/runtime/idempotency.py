"""Run idempotency (spec 7.1): the request hash that tells a replay from a conflict."""

from __future__ import annotations

import hashlib
import json
from typing import Any


def request_hash(*, text: str, location: dict[str, Any] | None, conversation_id: str) -> str:
    """SHA-256 of the canonical JSON of text, location and conversation id.

    The tool token is not in the hash: NestJS mints a new one for every request."""
    canonical = json.dumps(
        {"text": text, "location": location, "conversationId": conversation_id},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode()).hexdigest()
