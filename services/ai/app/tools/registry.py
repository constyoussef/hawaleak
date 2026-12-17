"""Tool registry (tool-contracts.md section 2): schema-checked tools, nothing else.

Phase 2 builds the registry and its checks; the five real tools arrive in Phase 3. Tests
register fake tools with in-process handlers. Deviations from the spec text: `ToolSpec` is a
frozen dataclass (not a Generic pydantic model); `handler` is an in-process alternative to
`endpoint` for tests; error names are the lower-case `ToolErrorType` of the FastAPI spec.
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel

from app.contracts.tools import RETRYABLE_TOOL_ERRORS, ToolErrorType
from app.providers.base import ToolSpecForModel

if TYPE_CHECKING:
    from app.core.run_context import RunContext

NAME_RE = re.compile(r"^[a-z]+\.[a-z]+$")


class ToolKind(StrEnum):
    READ_ONLY = "read_only"
    CLIENT_ACTION = "client_action"
    APPROVAL_REQUIRED = "approval_required"  # [FUTURE]


class ToolFailure(Exception):
    """Raised by a handler for an expected failure. Anything else becomes `unavailable`."""

    def __init__(self, type_: ToolErrorType, message: str = "", *, retryable: bool | None = None):
        super().__init__(message or type_)
        self.type = type_
        self.retryable = retryable if retryable is not None else type_ in RETRYABLE_TOOL_ERRORS


ToolHandler = Callable[[BaseModel, "RunContext"], Awaitable[BaseModel | dict[str, Any]]]


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    input_model: type[BaseModel]
    output_model: type[BaseModel] | None
    kind: ToolKind = ToolKind.READ_ONLY
    endpoint: str | None = None  # /internal/ai-tools/places-search (Phase 3)
    handler: ToolHandler | None = field(default=None, compare=False)
    hints_ar: str = ""
    timeout_s: float = 4.0  # 3 to 5 s (README limits)
    max_retries: int = 2  # capped by AI_TOOL_MAX_RETRIES
    retry_on: frozenset[ToolErrorType] = RETRYABLE_TOOL_ERRORS
    idempotent: bool = True
    per_run_max_calls: int = 6  # inside the global AI_MAX_TOOL_CALLS


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, ToolSpec] = {}

    def register(self, spec: ToolSpec) -> None:
        if not NAME_RE.match(spec.name):
            raise ValueError(f"bad tool name: {spec.name!r}")
        if spec.name in self._tools:
            raise ValueError(f"duplicate tool: {spec.name}")
        if spec.kind is ToolKind.READ_ONLY and spec.endpoint is None and spec.handler is None:
            raise ValueError(f"read-only tool {spec.name} needs an endpoint or a handler")
        if spec.input_model.model_config.get("extra") != "forbid":
            raise ValueError(f"{spec.name}: input model must set extra='forbid'")
        if not 0 < spec.timeout_s <= 10:
            raise ValueError(f"{spec.name}: timeout_s must be in (0, 10]")
        self._tools[spec.name] = spec

    def get(self, name: str) -> ToolSpec | None:
        return self._tools.get(name)

    def names(self) -> set[str]:
        return set(self._tools)

    def for_run(self, allowed: set[str] | None = None) -> list[ToolSpec]:
        """Specs the model may see: the registry intersected with the token's `tools` claim."""
        return [s for n, s in sorted(self._tools.items()) if allowed is None or n in allowed]

    def model_schemas(self, allowed: set[str] | None = None) -> list[ToolSpecForModel]:
        """`{name, description, input schema}` per tool. Output schemas are never given."""
        return [
            ToolSpecForModel(
                name=s.name,
                description=f"{s.description} {s.hints_ar}".strip(),
                input_json_schema=s.input_model.model_json_schema(),
            )
            for s in self.for_run(allowed)
        ]
