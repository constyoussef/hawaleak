"""Base class of every contract model: snake_case in Python, camelCase on the wire."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class ContractModel(BaseModel):
    """Every JSON body and SSE payload is camelCase on every wire (README: Wire casing).

    Serialise with `by_alias=True` (FastAPI does it for response models).
    """

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
        # A field with a default is always present on the wire: the exported response schema
        # marks it required, so the TypeScript mirror gets `kind: 'x'`, not `kind?: 'x'`.
        json_schema_serialization_defaults_required=True,
    )
