"""Provider abstraction (agent-runtime.md 9.2): types, errors and the adapter Protocol.

Nothing here knows a vendor. Adapters map their wire format to these models and raise
`ProviderError` for every failure, so the router can retry and fall back uniformly.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Generic, Literal, Protocol, TypeVar

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.contracts.tools import ToolCall

T = TypeVar("T", bound=BaseModel)

Role = Literal["system", "user", "assistant", "tool"]
ModelTask = Literal["intent", "plan", "judge", "summarize_context", "answer", "title"]
ProviderErrorKind = Literal[
    "timeout", "rate_limited", "unavailable", "bad_request", "content_filter", "auth", "bad_output"
]
FinishReason = Literal["stop", "length", "tool_calls", "content_filter", "error"]

# Kinds that count towards the circuit breaker (agent-runtime.md 9.5).
BREAKER_KINDS: frozenset[ProviderErrorKind] = frozenset(
    {"timeout", "unavailable", "rate_limited", "auth"}
)


class ProviderError(Exception):
    """Every adapter failure. The message never contains a request body or a key."""

    def __init__(
        self,
        kind: ProviderErrorKind,
        message: str = "",
        *,
        retryable: bool | None = None,
        retry_after_s: float | None = None,
        status: int | None = None,
    ) -> None:
        super().__init__(message or kind)
        self.kind = kind
        self.retryable = (
            retryable
            if retryable is not None
            else kind in ("timeout", "unavailable", "rate_limited")
        )
        self.retry_after_s = retry_after_s
        self.status = status


class ChatMessage(BaseModel):
    model_config = ConfigDict(frozen=True)

    role: Role
    content: str = ""
    tool_call_id: str | None = None  # role "tool"
    tool_calls: list[ToolCall] = Field(default_factory=list)  # role "assistant"


class ToolSpecForModel(BaseModel):
    """What the model is shown about a tool. Built from the registry."""

    model_config = ConfigDict(frozen=True)

    name: str
    description: str
    input_json_schema: dict[str, object]


class Usage(BaseModel):
    model_config = ConfigDict(frozen=True)

    input_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)
    cached_input_tokens: int = Field(default=0, ge=0)
    estimated: bool = False  # True when the vendor gave no counts: never shown as measured

    def __add__(self, other: Usage) -> Usage:
        return Usage(
            input_tokens=self.input_tokens + other.input_tokens,
            output_tokens=self.output_tokens + other.output_tokens,
            cached_input_tokens=self.cached_input_tokens + other.cached_input_tokens,
            estimated=self.estimated or other.estimated,
        )


ZERO_USAGE = Usage(input_tokens=0, output_tokens=0)


class ChatRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    model: str = ""  # filled in by the router from config
    messages: list[ChatMessage]
    tools: list[ToolSpecForModel] = Field(default_factory=list)
    tool_choice: Literal["auto", "none", "required"] = "auto"
    max_output_tokens: int = Field(gt=0)
    # None = the vendor default. Some models reject a non-default temperature, so the
    # adapter sends it only when set (deviation: spec default was 0.2).
    temperature: float | None = Field(default=None, ge=0, le=2)
    timeout_s: float = Field(default=15.0, gt=0)
    task: ModelTask | None = None  # lets the fake provider match a script; never sent


class ChatResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    text: str
    tool_calls: list[ToolCall] = Field(default_factory=list)
    usage: Usage
    finish_reason: FinishReason
    provider: str
    model: str
    latency_ms: int = 0


class StructuredRequest(BaseModel, Generic[T]):
    model_config = ConfigDict(frozen=True, arbitrary_types_allowed=True)

    chat: ChatRequest
    output_model: type[T]


class StructuredResponse(BaseModel, Generic[T]):
    model_config = ConfigDict(frozen=True)

    value: T
    usage: Usage
    provider: str
    model: str
    latency_ms: int = 0
    repaired: bool = False


class StreamDelta(BaseModel):
    model_config = ConfigDict(frozen=True)

    kind: Literal["text", "tool_call", "usage", "done"]
    text: str | None = None
    tool_call: ToolCall | None = None  # emitted whole, when complete
    usage: Usage | None = None
    finish_reason: FinishReason | None = None  # on "done"


class ProviderHealth(BaseModel):
    model_config = ConfigDict(frozen=True)

    ok: bool
    checked_at_monotonic: float = 0.0


class ProviderAdapter(Protocol):
    name: str

    async def chat(self, req: ChatRequest) -> ChatResponse: ...

    async def structured(self, req: StructuredRequest[T]) -> StructuredResponse[T]: ...

    def stream(self, req: ChatRequest) -> AsyncIterator[StreamDelta]: ...

    async def health(self) -> ProviderHealth: ...


def parse_json_object(text: str) -> object:
    """Parse model text as JSON; tolerate a fenced block. Raises ValueError."""
    body = text.strip()
    if body.startswith("```"):
        body = body.strip("`")
        if body.lower().startswith("json"):
            body = body[4:]
    return json.loads(body)


async def structured_with_repair(
    req: StructuredRequest[T],
    call: Callable[[ChatRequest], Awaitable[ChatResponse]],
) -> StructuredResponse[T]:
    """Validate the model's JSON against `output_model`; one repair attempt (agent-runtime 6.2).

    The repair re-sends the request plus the validation error text. Usage of both attempts is
    summed. After the second failure the call fails with `ProviderError("bad_output")`, and
    the caller uses its deterministic fallback.
    """
    first = await call(req.chat)
    usage = first.usage
    try:
        value = req.output_model.model_validate(parse_json_object(first.text))
        return StructuredResponse[T](
            value=value,
            usage=usage,
            provider=first.provider,
            model=first.model,
            latency_ms=first.latency_ms,
            repaired=False,
        )
    except (ValueError, ValidationError) as err:
        problem = str(err)[:500]
    repair = req.chat.model_copy(
        update={
            "messages": [
                *req.chat.messages,
                ChatMessage(role="assistant", content=first.text[:2000]),
                ChatMessage(
                    role="user",
                    content=f"That was not valid for the schema: {problem}. Reply with JSON only.",
                ),
            ]
        }
    )
    second = await call(repair)
    usage = usage + second.usage
    try:
        value = req.output_model.model_validate(parse_json_object(second.text))
    except (ValueError, ValidationError) as err:
        raise ProviderError("bad_output", "structured output invalid after repair") from err
    return StructuredResponse[T](
        value=value,
        usage=usage,
        provider=second.provider,
        model=second.model,
        latency_ms=first.latency_ms + second.latency_ms,
        repaired=True,
    )
