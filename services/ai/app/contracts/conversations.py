"""Conversation request and response models (fastapi-service-specification.md 6.2).

Shapes follow `nestjs-api-specification.md` 4 (`AiConversation`, `AiMessage`,
`AiConversationDetail`) so NestJS forwards them untouched. Message parts are the same `UserPart`
envelope as on the stream, so the app's one reducer reads live events and history alike.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import Field

from app.contracts.base import ContractModel
from app.contracts.parts import UserPart

ConversationStatus = Literal["active", "archived"]
TitleSource = Literal["auto", "user", "model"]


class ConversationOut(ContractModel):
    id: str
    title: str | None
    title_source: TitleSource
    status: ConversationStatus
    created_at: datetime
    updated_at: datetime
    last_message_at: datetime
    message_count: int


class CreateConversationIn(ContractModel):
    # The column allows 1 to 80 characters (database-design.md 4.1), which wins over the 120
    # the first draft of the spec wrote.
    title: str | None = Field(default=None, min_length=1, max_length=80)


class PatchConversationIn(ContractModel):
    title: str | None = Field(default=None, min_length=1, max_length=80)
    status: ConversationStatus | None = None


class ConversationPage(ContractModel):
    items: list[ConversationOut]
    next_cursor: str | None


class MessageOut(ContractModel):
    id: str
    seq: int
    role: Literal["user", "assistant"]
    status: Literal["complete", "partial", "failed"]
    run_id: str | None
    created_at: datetime
    parts: list[UserPart]  # only `visibility = 'user'` parts, by ordinal


class ConversationDetail(ContractModel):
    conversation: ConversationOut
    messages: list[MessageOut]  # oldest first within the page
    has_more_before: bool
