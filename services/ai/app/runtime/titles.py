"""The automatic conversation title: the first words of the first message (spec 7, step 11)."""

from __future__ import annotations

TITLE_MAX_CHARS = 80  # ck_conversations_title_len
TITLE_MAX_WORDS = 6


def derive_title(text: str) -> str | None:
    words = text.split()[:TITLE_MAX_WORDS]
    title = " ".join(words)
    if len(title) > TITLE_MAX_CHARS:
        title = title[:TITLE_MAX_CHARS].rstrip()
    return title or None
