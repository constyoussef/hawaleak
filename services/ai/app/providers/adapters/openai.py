"""OpenAI adapter over httpx (no SDK, fastapi-service-specification.md section 1).

Wire format: Chat Completions, `POST {base_url}/chat/completions`. Shapes were read on
2026-12-16 from https://developers.openai.com/api/reference/resources/chat (the former
platform.openai.com/docs/api-reference/chat/create) :

  request   model, messages[{role, content | tool_calls | tool_call_id}], tools[{type:"function",
            function:{name, description, parameters, strict}}], tool_choice, max_completion_tokens,
            response_format {type:"json_schema", json_schema:{name, schema, strict}}, stream,
            stream_options {include_usage}
  response  choices[0].message {content, refusal, tool_calls[{id, type:"function",
            function:{name, arguments(JSON string)}}]}, choices[0].finish_reason in
            stop | length | tool_calls | content_filter, usage {prompt_tokens, completion_tokens,
            prompt_tokens_details.cached_tokens}
  stream    SSE `data: {chat.completion.chunk}` lines, `delta.tool_calls[{index, id?, type?,
            function:{name?, arguments?}}]`, a last chunk with `choices: []` and `usage` when
            include_usage is set, then `data: [DONE]`

Not confirmed from the docs (see the Phase 2 report): the exact 429/5xx error body, the
`insufficient_quota` code, `system` vs `developer` role per model, and whether each model accepts
`temperature`. The adapter therefore sends `temperature` only when asked and never reads an error
body beyond `error.code`. No key, header or body is ever logged or put in an exception message.
"""

from __future__ import annotations

import json
import time
from collections.abc import AsyncIterator
from typing import Any, Literal, cast

import httpx
from pydantic import SecretStr

from app.contracts.tools import ToolCall
from app.providers.base import (
    ChatMessage,
    ChatRequest,
    ChatResponse,
    FinishReason,
    ProviderError,
    ProviderHealth,
    StreamDelta,
    StructuredRequest,
    StructuredResponse,
    T,
    Usage,
    structured_with_repair,
)
from app.providers.pricing import CHARS_PER_TOKEN, estimate_input_tokens

PROVIDER_NAME = "openai"
MAX_RETRY_AFTER_S = 2.0  # agent-runtime.md 6.2: honour Retry-After up to 2 s

# OpenAI tool names allow only [a-zA-Z0-9_-] up to 64 characters; ours contain a dot
# (`places.search`). The dot travels as a double underscore and is restored on the way back.
_DOT = "__"

_FINISH: dict[str, FinishReason] = {
    "stop": "stop",
    "length": "length",
    "tool_calls": "tool_calls",
    "content_filter": "content_filter",
}


def wire_tool_name(name: str) -> str:
    return name.replace(".", _DOT)


def internal_tool_name(name: str) -> str:
    return name.replace(_DOT, ".")


_SCHEMA_MAPS = ("properties", "$defs", "definitions", "patternProperties")


def strictify_schema(schema: object) -> object:
    """Make a Pydantic JSON Schema acceptable to strict mode.

    Strict structured outputs need `additionalProperties: false` on every object and every
    property listed in `required` (https://developers.openai.com/api/docs/guides/structured-outputs).
    Strict mode also rejects `default` (and any keyword next to a `$ref`), so defaults are
    dropped and a `$ref` node keeps only the reference. Property *names* are never touched.
    """
    if isinstance(schema, list):
        return [strictify_schema(s) for s in schema]
    if not isinstance(schema, dict):
        return schema
    out: dict[str, Any] = {}
    for key, value in schema.items():
        if key == "default":
            continue
        if key in _SCHEMA_MAPS and isinstance(value, dict):
            out[key] = {name: strictify_schema(sub) for name, sub in value.items()}
        else:
            out[key] = strictify_schema(value)
    if "$ref" in out:
        return {"$ref": out["$ref"]}
    props = out.get("properties")
    if out.get("type") == "object" or isinstance(props, dict):
        out["additionalProperties"] = False
        if isinstance(props, dict):
            out["required"] = list(props.keys())
    return out


def _parse_retry_after(value: str | None) -> float | None:
    if not value:
        return None
    try:
        return min(max(float(value), 0.0), MAX_RETRY_AFTER_S)
    except ValueError:
        return None


class OpenAIAdapter:
    name = PROVIDER_NAME

    def __init__(
        self,
        api_key: SecretStr,
        client: httpx.AsyncClient,
        *,
        base_url: str = "https://api.openai.com/v1",
        system_role: Literal["system", "developer"] = "system",
        strict_schema: bool = True,
        stream_idle_s: float = 10.0,
    ) -> None:
        self._key = api_key
        self._client = client
        self._base = base_url.rstrip("/")
        self._system_role = system_role
        self._strict = strict_schema
        self._idle_s = stream_idle_s

    # ---- request building -------------------------------------------------
    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._key.get_secret_value()}",
            "Content-Type": "application/json",
        }

    def _message(self, m: ChatMessage) -> dict[str, Any]:
        if m.role == "tool":
            return {"role": "tool", "tool_call_id": m.tool_call_id, "content": m.content}
        if m.role == "assistant" and m.tool_calls:
            return {
                "role": "assistant",
                "content": m.content or None,
                "tool_calls": [
                    {
                        "id": tc.call_id,
                        "type": "function",
                        "function": {
                            "name": wire_tool_name(tc.name),
                            "arguments": json.dumps(tc.arguments, ensure_ascii=False),
                        },
                    }
                    for tc in m.tool_calls
                ],
            }
        role = self._system_role if m.role == "system" else m.role
        return {"role": role, "content": m.content}

    def build_body(self, req: ChatRequest, *, stream: bool = False) -> dict[str, Any]:
        body: dict[str, Any] = {
            "model": req.model,
            "messages": [self._message(m) for m in req.messages],
            "max_completion_tokens": req.max_output_tokens,
        }
        if req.temperature is not None:
            body["temperature"] = req.temperature
        if req.tools:
            body["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": wire_tool_name(t.name),
                        "description": t.description,
                        "parameters": t.input_json_schema,
                    },
                }
                for t in req.tools
            ]
            body["tool_choice"] = req.tool_choice
        if stream:
            body["stream"] = True
            body["stream_options"] = {"include_usage": True}
        return body

    # ---- response parsing ---------------------------------------------------
    @staticmethod
    def _usage(raw: object, req: ChatRequest, text: str) -> Usage:
        if isinstance(raw, dict) and isinstance(raw.get("prompt_tokens"), int):
            details = raw.get("prompt_tokens_details")
            cached = details.get("cached_tokens", 0) if isinstance(details, dict) else 0
            return Usage(
                input_tokens=raw["prompt_tokens"],
                output_tokens=int(raw.get("completion_tokens", 0)),
                cached_input_tokens=cached if isinstance(cached, int) else 0,
            )
        # The vendor sent no counts: estimate, and say so. Never presented as measured.
        return Usage(
            input_tokens=estimate_input_tokens(req),
            output_tokens=max(1, len(text) // CHARS_PER_TOKEN),
            estimated=True,
        )

    @staticmethod
    def _tool_call(raw: dict[str, Any]) -> ToolCall:
        fn = raw.get("function") or {}
        args_text = fn.get("arguments") or "{}"
        try:
            parsed = json.loads(args_text)
            arguments: dict[str, Any] = parsed if isinstance(parsed, dict) else {"_raw": args_text}
        except ValueError:
            # Invalid JSON from the model: keep it visible so the schema check rejects it and
            # the model gets an "invalid arguments" observation instead of a silent drop.
            arguments = {"_raw": str(args_text)[:500]}
        return ToolCall(
            call_id=str(raw.get("id") or ""),
            name=internal_tool_name(str(fn.get("name") or "")),
            arguments=arguments,
        )

    def _error(self, response: httpx.Response) -> ProviderError:
        status = response.status_code
        code: str | None = None
        try:
            err = response.json().get("error")
            if isinstance(err, dict) and isinstance(err.get("code"), str):
                code = err["code"]
        except (ValueError, AttributeError):
            pass
        retry_after = _parse_retry_after(response.headers.get("retry-after"))
        if status == 429:
            if code == "insufficient_quota":  # unconfirmed in the docs; billing, not load
                return ProviderError("auth", "quota exhausted", retryable=False, status=status)
            return ProviderError(
                "rate_limited", "rate limited", retry_after_s=retry_after, status=status
            )
        if status in (401, 403):
            return ProviderError("auth", "provider refused the key", status=status)
        if status >= 500:
            return ProviderError(
                "unavailable", f"provider error {status}", retry_after_s=retry_after, status=status
            )
        if code == "content_filter":
            return ProviderError("content_filter", "blocked by the provider", status=status)
        return ProviderError(
            "bad_request", f"provider rejected the request ({status})", status=status
        )

    @staticmethod
    def _transport_error(err: httpx.HTTPError) -> ProviderError:
        if isinstance(err, httpx.TimeoutException):
            return ProviderError("timeout", "provider timed out")
        return ProviderError("unavailable", "provider unreachable")

    # ---- ProviderAdapter ----------------------------------------------------
    async def chat(self, req: ChatRequest) -> ChatResponse:
        return await self._chat(req, response_format=None)

    async def _chat(
        self, req: ChatRequest, *, response_format: dict[str, Any] | None
    ) -> ChatResponse:
        body = self.build_body(req)
        if response_format is not None:
            body["response_format"] = response_format
        started = time.monotonic()
        try:
            response = await self._client.post(
                f"{self._base}/chat/completions",
                headers=self._headers(),
                json=body,
                timeout=req.timeout_s,
            )
        except httpx.HTTPError as err:
            raise self._transport_error(err) from None
        if response.status_code != 200:
            raise self._error(response)
        try:
            data = response.json()
            choice = data["choices"][0]
            message = choice["message"]
        except (ValueError, KeyError, IndexError, TypeError):
            raise ProviderError("unavailable", "malformed provider response") from None
        if message.get("refusal"):
            raise ProviderError("content_filter", "the model refused", retryable=False)
        text = message.get("content") or ""
        calls = [self._tool_call(tc) for tc in (message.get("tool_calls") or [])]
        finish = _FINISH.get(str(choice.get("finish_reason")), "error")
        return ChatResponse(
            text=text,
            tool_calls=calls,
            usage=self._usage(data.get("usage"), req, text),
            finish_reason=finish,
            provider=self.name,
            model=str(data.get("model") or req.model),
            latency_ms=int((time.monotonic() - started) * 1000),
        )

    async def structured(self, req: StructuredRequest[T]) -> StructuredResponse[T]:
        schema = req.output_model.model_json_schema()
        if self._strict:
            schema = cast(dict[str, Any], strictify_schema(schema))
        response_format = {
            "type": "json_schema",
            "json_schema": {
                "name": req.output_model.__name__[:64],
                "schema": schema,
                "strict": self._strict,
            },
        }

        async def call(chat: ChatRequest) -> ChatResponse:
            return await self._chat(chat, response_format=response_format)

        return await structured_with_repair(req, call)

    async def stream(self, req: ChatRequest) -> AsyncIterator[StreamDelta]:
        body = self.build_body(req, stream=True)
        usage: Usage | None = None
        finish: FinishReason = "stop"
        partial: dict[int, dict[str, Any]] = {}
        text_len = 0
        timeout = httpx.Timeout(self._idle_s, connect=5.0, read=self._idle_s)
        try:
            async with self._client.stream(
                "POST",
                f"{self._base}/chat/completions",
                headers=self._headers(),
                json=body,
                timeout=timeout,
            ) as response:
                if response.status_code != 200:
                    await response.aread()
                    raise self._error(response)
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    try:
                        chunk = json.loads(payload)
                    except ValueError:
                        raise ProviderError("unavailable", "malformed stream chunk") from None
                    if chunk.get("usage"):
                        usage = self._usage(chunk["usage"], req, "")
                    for choice in chunk.get("choices") or []:
                        delta = choice.get("delta") or {}
                        if delta.get("content"):
                            text_len += len(delta["content"])
                            yield StreamDelta(kind="text", text=delta["content"])
                        for tc in delta.get("tool_calls") or []:
                            slot = partial.setdefault(
                                int(tc.get("index", 0)), {"id": "", "name": "", "arguments": ""}
                            )
                            if tc.get("id"):
                                slot["id"] = tc["id"]
                            fn = tc.get("function") or {}
                            if fn.get("name"):
                                slot["name"] += fn["name"]
                            if fn.get("arguments"):
                                slot["arguments"] += fn["arguments"]
                        if choice.get("finish_reason"):
                            finish = _FINISH.get(str(choice["finish_reason"]), "error")
        except httpx.HTTPError as err:
            raise self._transport_error(err) from None
        for index in sorted(partial):
            slot = partial[index]
            yield StreamDelta(
                kind="tool_call",
                tool_call=self._tool_call(
                    {
                        "id": slot["id"],
                        "function": {"name": slot["name"], "arguments": slot["arguments"]},
                    }
                ),
            )
        if usage is None:
            usage = Usage(
                input_tokens=estimate_input_tokens(req),
                output_tokens=max(1, text_len // CHARS_PER_TOKEN),
                estimated=True,
            )
        yield StreamDelta(kind="usage", usage=usage)
        yield StreamDelta(kind="done", finish_reason=finish)

    async def health(self) -> ProviderHealth:
        # Never calls the network: a health probe would spend money and need a key in CI.
        return ProviderHealth(ok=True, checked_at_monotonic=time.monotonic())
