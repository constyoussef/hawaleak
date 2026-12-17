"""Scripted provider for tests and local runs (agent-runtime.md 9.6). No network, deterministic.

A script is a list of `ScriptedTurn`. Each model call consumes the first turn whose `task` is
None or equals the request's task. With `repeat_last=True` the last turn repeats forever, which
is how a test makes a model that never stops asking for tools.
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import AsyncIterator

from pydantic import BaseModel, ConfigDict, Field

from app.contracts.tools import ToolCall
from app.providers.base import (
    ChatRequest,
    ChatResponse,
    ModelTask,
    ProviderError,
    ProviderErrorKind,
    ProviderHealth,
    StreamDelta,
    StructuredRequest,
    StructuredResponse,
    T,
    Usage,
    structured_with_repair,
)


class ScriptedTurn(BaseModel):
    model_config = ConfigDict(frozen=True)

    task: ModelTask | None = None  # match by task, or None for "next in order"
    text: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list)
    structured: dict[str, object] | None = None  # becomes the JSON text of the reply
    usage: Usage = Usage(input_tokens=100, output_tokens=50)
    delay_s: float = 0.0
    error: ProviderErrorKind | None = None  # raise this instead of answering
    retry_after_s: float | None = None
    stream_chunks: list[str] = Field(default_factory=list)


class FakeProvider:
    """Implements `ProviderAdapter`. `calls` records every request for assertions."""

    def __init__(
        self,
        script: list[ScriptedTurn] | None = None,
        *,
        name: str = "fake",
        repeat_last: bool = False,
        auto_delay_s: float | None = None,
    ) -> None:
        self.name = name
        # Service mode (`AI_FAKE_AUTO_DELAY_S`): with no script, answer every call by itself
        # after this delay. Used by the load test (testing-and-evaluation.md 3.9). A scripted
        # provider (tests, evaluation) never sets it.
        self._auto_delay_s = auto_delay_s
        self._script = list(script or [])
        self._repeat_last = repeat_last
        self._last: ScriptedTurn | None = None
        self.calls: list[ChatRequest] = []

    def _take(self, req: ChatRequest) -> ScriptedTurn:
        for i, turn in enumerate(self._script):
            if turn.task is None or turn.task == req.task:
                self._last = turn
                if not (self._repeat_last and len(self._script) == 1):
                    del self._script[i]
                return turn
        if self._repeat_last and self._last is not None:
            return self._last
        if self._auto_delay_s is not None:
            return self._auto_turn(req)
        raise ProviderError("bad_request", "fake provider script exhausted")

    def _auto_turn(self, req: ChatRequest) -> ScriptedTurn:
        """One canned answer per task: the intent is the message itself as one search need."""
        usage = Usage(input_tokens=650, output_tokens=180)
        delay = self._auto_delay_s or 0.0
        if req.task != "intent":
            return ScriptedTurn(text="ok", usage=usage, delay_s=delay)
        last = next((m.content for m in reversed(req.messages) if m.role == "user"), "")
        message = last.split("message:\n", 1)[-1].strip()[:60] or "?"
        frame: dict[str, object] = {
            "needs": [
                {
                    "id": "n1",
                    "text_original": message,
                    "text_normalised": message,
                    "kind": "product",
                    "category_hints": [],
                    "alt_phrasings": [],
                }
            ],
            "location": {"kind": "near_me", "area_text": None},
            "language": "ar",
            "dialect": "egyptian",
            "urgency": "none",
            "ambiguity": "none",
            "clarifying_question_key": None,
            "request_kind": "search",
        }
        return ScriptedTurn(task="intent", structured=frame, usage=usage, delay_s=delay)

    async def _run_turn(self, turn: ScriptedTurn, req: ChatRequest) -> None:
        if turn.delay_s:
            try:
                async with asyncio.timeout(req.timeout_s):
                    await asyncio.sleep(turn.delay_s)
            except TimeoutError as err:
                raise ProviderError("timeout", "fake timeout") from err
        if turn.error is not None:
            raise ProviderError(turn.error, f"fake {turn.error}", retry_after_s=turn.retry_after_s)

    def _text(self, turn: ScriptedTurn) -> str:
        return json.dumps(turn.structured) if turn.structured is not None else turn.text

    async def chat(self, req: ChatRequest) -> ChatResponse:
        self.calls.append(req)
        started = time.monotonic()
        turn = self._take(req)
        await self._run_turn(turn, req)
        return ChatResponse(
            text=self._text(turn),
            tool_calls=list(turn.tool_calls),
            usage=turn.usage,
            finish_reason="tool_calls" if turn.tool_calls else "stop",
            provider=self.name,
            model=req.model,
            latency_ms=int((time.monotonic() - started) * 1000),
        )

    async def structured(self, req: StructuredRequest[T]) -> StructuredResponse[T]:
        return await structured_with_repair(req, self.chat)

    async def stream(self, req: ChatRequest) -> AsyncIterator[StreamDelta]:
        self.calls.append(req)
        turn = self._take(req)
        await self._run_turn(turn, req)
        chunks = turn.stream_chunks or ([turn.text] if turn.text else [])
        for chunk in chunks:
            yield StreamDelta(kind="text", text=chunk)
        for call in turn.tool_calls:
            yield StreamDelta(kind="tool_call", tool_call=call)
        yield StreamDelta(kind="usage", usage=turn.usage)
        yield StreamDelta(kind="done", finish_reason="tool_calls" if turn.tool_calls else "stop")

    async def health(self) -> ProviderHealth:
        return ProviderHealth(ok=True, checked_at_monotonic=time.monotonic())
