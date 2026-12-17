"""Part rows <-> Pydantic part models (database-design.md 4.3 and 5).

Writing: the part model is the validation (`extra="forbid"`), and the row keeps
(`part_type`, `schema_version`, `payload`). Reading: the stored (type, version) picks the model;
a row that no model reads (a type this build does not know) is skipped and logged, never fatal,
so one odd row cannot break a conversation's history.
"""

from __future__ import annotations

import logging
from typing import Any

from pydantic import TypeAdapter, ValidationError

from app.contracts.parts import UserPart
from app.persistence.records import PartRecord

log = logging.getLogger(__name__)

_ADAPTER: TypeAdapter[UserPart] = TypeAdapter(UserPart)


def to_record(part: UserPart) -> PartRecord:
    return PartRecord(
        id=part.part_id,
        ordinal=part.ordinal,
        part_type=part.type,
        schema_version=part.schema_version,
        visibility="user",
        payload=part.payload.model_dump(mode="json", by_alias=True),
        created_at=part.created_at,
    )


def from_record(record: PartRecord, message_id: str) -> UserPart | None:
    raw: dict[str, Any] = {
        "partId": record.id,
        "messageId": message_id,
        "ordinal": record.ordinal,
        "type": record.part_type,
        "schemaVersion": record.schema_version,
        "createdAt": record.created_at,
        "payload": record.payload,
    }
    try:
        return _ADAPTER.validate_python(raw)
    except ValidationError:
        log.warning(
            "unreadable part skipped",
            extra={
                "fields": {
                    "event": "part.unreadable",
                    "partType": record.part_type,
                    "schemaVersion": record.schema_version,
                }
            },
        )
        return None
