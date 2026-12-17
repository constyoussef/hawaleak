"""OpenAI adapter contract tests: respx replays the documented Chat Completions shapes.

Shapes: https://developers.openai.com/api/reference/resources/chat (read 2026-12-16).
No test reaches the network: respx fails any unmocked request.
"""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest
import respx
from pydantic import BaseModel, SecretStr

from app.contracts.tools import ToolCall
from app.providers.adapters.openai import (
    OpenAIAdapter,
    internal_tool_name,
    strictify_schema,
    wire_tool_name,
)
from app.providers.base import (
    ChatMessage,
    ChatRequest,
    ProviderError,
    StructuredRequest,
    ToolSpecForModel,
)

KEY = "sk-test-not-a-real-key-0000"
URL = "https://api.test/v1/chat/completions"


def completion(
    message: dict[str, Any], finish: str = "stop", usage: Any = "default"
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "id": "chatcmpl-1",
        "object": "chat.completion",
        "created": 1,
        "model": "m-wire",
        "choices": [
            {
                "index": 0,
                "message": {"role": "assistant", "refusal": None, **message},
                "logprobs": None,
                "finish_reason": finish,
            }
        ],
    }
    if usage == "default":
        usage = {
            "prompt_tokens": 82,
            "completion_tokens": 17,
            "total_tokens": 99,
            "prompt_tokens_details": {"cached_tokens": 8, "audio_tokens": 0},
            "completion_tokens_details": {"reasoning_tokens": 0},
        }
    if usage is not None:
        body["usage"] = usage
    return body


@pytest.fixture
async def adapter() -> OpenAIAdapter:  # type: ignore[misc]
    async with httpx.AsyncClient() as client:
        yield OpenAIAdapter(SecretStr(KEY), client, base_url="https://api.test/v1")  # type: ignore[misc]


def req(**kw: Any) -> ChatRequest:
    base: dict[str, Any] = {
        "model": "m1",
        "messages": [
            ChatMessage(role="system", content="s"),
            ChatMessage(role="user", content="hi"),
        ],
        "max_output_tokens": 50,
        "timeout_s": 5,
    }
    return ChatRequest(**{**base, **kw})


@respx.mock
async def test_plain_chat_request_and_response(adapter: OpenAIAdapter) -> None:
    route = respx.post(URL).mock(
        return_value=httpx.Response(200, json=completion({"content": "hello"}))
    )
    out = await adapter.chat(req())
    sent = json.loads(route.calls[0].request.content)
    assert sent["model"] == "m1"
    assert sent["max_completion_tokens"] == 50
    assert "max_tokens" not in sent and "temperature" not in sent and "tools" not in sent
    assert sent["messages"][0] == {"role": "system", "content": "s"}
    assert route.calls[0].request.headers["authorization"] == f"Bearer {KEY}"
    assert out.text == "hello" and out.finish_reason == "stop"
    assert (out.usage.input_tokens, out.usage.output_tokens) == (82, 17)
    assert out.usage.cached_input_tokens == 8 and out.usage.estimated is False
    assert out.provider == "openai" and out.model == "m-wire"


@respx.mock
async def test_temperature_is_sent_only_when_set(adapter: OpenAIAdapter) -> None:
    route = respx.post(URL).mock(
        return_value=httpx.Response(200, json=completion({"content": "x"}))
    )
    await adapter.chat(req(temperature=0.2))
    assert json.loads(route.calls[0].request.content)["temperature"] == 0.2


@respx.mock
async def test_tool_calling_request_and_parsed_calls(adapter: OpenAIAdapter) -> None:
    tool = ToolSpecForModel(
        name="places.search",
        description="Search",
        input_json_schema={"type": "object", "properties": {"q": {"type": "string"}}},
    )
    message = {
        "content": None,
        "tool_calls": [
            {
                "id": "call_abc",
                "type": "function",
                "function": {"name": "places__search", "arguments": '{"q":"pen"}'},
            },
            {
                "id": "call_def",
                "type": "function",
                "function": {"name": "areas__resolve", "arguments": "not json"},
            },
        ],
    }
    route = respx.post(URL).mock(
        return_value=httpx.Response(200, json=completion(message, "tool_calls"))
    )
    out = await adapter.chat(req(tools=[tool], tool_choice="auto"))
    sent = json.loads(route.calls[0].request.content)
    assert sent["tools"] == [
        {
            "type": "function",
            "function": {
                "name": "places__search",
                "description": "Search",
                "parameters": tool.input_json_schema,
            },
        }
    ]
    assert sent["tool_choice"] == "auto"
    assert out.finish_reason == "tool_calls"
    assert out.tool_calls[0] == ToolCall(
        call_id="call_abc", name="places.search", arguments={"q": "pen"}
    )
    # Invalid JSON arguments stay visible, so the schema check rejects them.
    assert out.tool_calls[1].name == "areas.resolve"
    assert out.tool_calls[1].arguments == {"_raw": "not json"}


@respx.mock
async def test_tool_history_is_sent_in_the_documented_shape(adapter: OpenAIAdapter) -> None:
    route = respx.post(URL).mock(
        return_value=httpx.Response(200, json=completion({"content": "ok"}))
    )
    msgs = [
        ChatMessage(role="user", content="hi"),
        ChatMessage(
            role="assistant",
            tool_calls=[ToolCall(call_id="c1", name="places.search", arguments={"q": "x"})],
        ),
        ChatMessage(role="tool", tool_call_id="c1", content='{"ok":true}'),
    ]
    await adapter.chat(req(messages=msgs))
    sent = json.loads(route.calls[0].request.content)["messages"]
    assert sent[1] == {
        "role": "assistant",
        "content": None,
        "tool_calls": [
            {
                "id": "c1",
                "type": "function",
                "function": {"name": "places__search", "arguments": '{"q": "x"}'},
            }
        ],
    }
    assert sent[2] == {"role": "tool", "tool_call_id": "c1", "content": '{"ok":true}'}


class Verdict(BaseModel):
    verdict: str
    score: int = 1


@respx.mock
async def test_structured_output_uses_strict_json_schema(adapter: OpenAIAdapter) -> None:
    route = respx.post(URL).mock(
        return_value=httpx.Response(
            200, json=completion({"content": '{"verdict":"likely","score":3}'})
        )
    )
    out = await adapter.structured(StructuredRequest[Verdict](chat=req(), output_model=Verdict))
    fmt = json.loads(route.calls[0].request.content)["response_format"]
    assert fmt["type"] == "json_schema"
    js = fmt["json_schema"]
    assert js["name"] == "Verdict" and js["strict"] is True
    assert js["schema"]["additionalProperties"] is False
    assert js["schema"]["required"] == ["verdict", "score"]
    assert out.value == Verdict(verdict="likely", score=3) and out.repaired is False


@respx.mock
async def test_structured_output_gets_one_repair_attempt(adapter: OpenAIAdapter) -> None:
    bad = httpx.Response(200, json=completion({"content": "not json"}))
    good = httpx.Response(200, json=completion({"content": '{"verdict":"ok","score":1}'}))
    route = respx.post(URL).mock(side_effect=[bad, good])
    out = await adapter.structured(StructuredRequest[Verdict](chat=req(), output_model=Verdict))
    assert out.repaired is True and route.call_count == 2
    assert out.usage.input_tokens == 164  # both attempts are billed
    second = json.loads(route.calls[1].request.content)["messages"]
    assert "not valid for the schema" in second[-1]["content"]


@respx.mock
async def test_structured_output_fails_after_the_repair(adapter: OpenAIAdapter) -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json=completion({"content": "nope"})))
    with pytest.raises(ProviderError) as exc:
        await adapter.structured(StructuredRequest[Verdict](chat=req(), output_model=Verdict))
    assert exc.value.kind == "bad_output"


@respx.mock
async def test_refusal_is_a_content_filter_error(adapter: OpenAIAdapter) -> None:
    respx.post(URL).mock(
        return_value=httpx.Response(
            200, json=completion({"content": None, "refusal": "I can't help"}, "stop")
        )
    )
    with pytest.raises(ProviderError) as exc:
        await adapter.chat(req())
    assert exc.value.kind == "content_filter" and exc.value.retryable is False


def sse(*chunks: dict[str, Any] | str) -> httpx.Response:
    lines = [c if isinstance(c, str) else json.dumps(c) for c in chunks]
    body = "".join(f"data: {line}\n\n" for line in lines)
    return httpx.Response(200, content=body.encode(), headers={"content-type": "text/event-stream"})


def chunk(delta: dict[str, Any], finish: str | None = None) -> dict[str, Any]:
    return {
        "id": "chatcmpl-1",
        "object": "chat.completion.chunk",
        "created": 1,
        "model": "m",
        "choices": [{"index": 0, "delta": delta, "logprobs": None, "finish_reason": finish}],
        "usage": None,
    }


@respx.mock
async def test_streaming_text_chunks_then_usage(adapter: OpenAIAdapter) -> None:
    usage_chunk = {
        "id": "chatcmpl-1",
        "object": "chat.completion.chunk",
        "created": 1,
        "model": "m",
        "choices": [],
        "usage": {
            "prompt_tokens": 10,
            "completion_tokens": 3,
            "total_tokens": 13,
            "prompt_tokens_details": {"cached_tokens": 0},
        },
    }
    route = respx.post(URL).mock(
        return_value=sse(
            chunk({"role": "assistant", "content": ""}),
            chunk({"content": "Hel"}),
            chunk({"content": "lo"}),
            chunk({}, "stop"),
            usage_chunk,
            "[DONE]",
        )
    )
    deltas = [d async for d in adapter.stream(req())]
    sent = json.loads(route.calls[0].request.content)
    assert sent["stream"] is True and sent["stream_options"] == {"include_usage": True}
    assert [d.text for d in deltas if d.kind == "text"] == ["Hel", "lo"]
    usage = next(d.usage for d in deltas if d.kind == "usage")
    assert usage is not None and (usage.input_tokens, usage.output_tokens) == (10, 3)
    assert deltas[-1].kind == "done" and deltas[-1].finish_reason == "stop"


@respx.mock
async def test_streaming_tool_call_fragments_are_assembled(adapter: OpenAIAdapter) -> None:
    respx.post(URL).mock(
        return_value=sse(
            chunk(
                {
                    "role": "assistant",
                    "tool_calls": [
                        {
                            "index": 0,
                            "id": "call_1",
                            "type": "function",
                            "function": {"name": "places__search", "arguments": ""},
                        }
                    ],
                }
            ),
            chunk({"tool_calls": [{"index": 0, "function": {"arguments": '{"q":'}}]}),
            chunk({"tool_calls": [{"index": 0, "function": {"arguments": '"pen"}'}}]}),
            chunk(
                {
                    "tool_calls": [
                        {
                            "index": 1,
                            "id": "call_2",
                            "type": "function",
                            "function": {"name": "areas__resolve", "arguments": "{}"},
                        }
                    ]
                }
            ),
            chunk({}, "tool_calls"),
            "[DONE]",
        )
    )
    deltas = [d async for d in adapter.stream(req())]
    calls = [d.tool_call for d in deltas if d.kind == "tool_call"]
    assert calls == [
        ToolCall(call_id="call_1", name="places.search", arguments={"q": "pen"}),
        ToolCall(call_id="call_2", name="areas.resolve", arguments={}),
    ]
    usage = next(d.usage for d in deltas if d.kind == "usage")
    assert usage is not None and usage.estimated is True  # no usage chunk: estimated, flagged
    assert deltas[-1].finish_reason == "tool_calls"


@pytest.mark.parametrize(
    ("response", "kind", "retryable"),
    [
        (
            httpx.Response(
                429, json={"error": {"code": "rate_limit_exceeded"}}, headers={"retry-after": "30"}
            ),
            "rate_limited",
            True,
        ),
        (httpx.Response(429, json={"error": {"code": "insufficient_quota"}}), "auth", False),
        (httpx.Response(500, json={"error": {"message": "boom"}}), "unavailable", True),
        (httpx.Response(503, text="<html>"), "unavailable", True),
        (httpx.Response(401, json={"error": {"code": "invalid_api_key"}}), "auth", False),
        (httpx.Response(400, json={"error": {"message": "bad"}}), "bad_request", False),
    ],
)
@respx.mock
async def test_http_errors_map_to_provider_errors(
    adapter: OpenAIAdapter, response: httpx.Response, kind: str, retryable: bool
) -> None:
    respx.post(URL).mock(return_value=response)
    with pytest.raises(ProviderError) as exc:
        await adapter.chat(req())
    assert exc.value.kind == kind and exc.value.retryable is retryable
    assert KEY not in str(exc.value)


@respx.mock
async def test_retry_after_is_capped_at_two_seconds(adapter: OpenAIAdapter) -> None:
    respx.post(URL).mock(return_value=httpx.Response(429, headers={"retry-after": "30"}, json={}))
    with pytest.raises(ProviderError) as exc:
        await adapter.chat(req())
    assert exc.value.retry_after_s == 2.0


@respx.mock
async def test_timeout_and_connection_errors(adapter: OpenAIAdapter) -> None:
    respx.post(URL).mock(side_effect=httpx.ReadTimeout("slow"))
    with pytest.raises(ProviderError) as t:
        await adapter.chat(req())
    assert t.value.kind == "timeout" and t.value.retryable
    respx.post(URL).mock(side_effect=httpx.ConnectError("down"))
    with pytest.raises(ProviderError) as c:
        await adapter.chat(req())
    assert c.value.kind == "unavailable"


@respx.mock
async def test_stream_error_status_is_mapped(adapter: OpenAIAdapter) -> None:
    respx.post(URL).mock(
        return_value=httpx.Response(429, json={"error": {"code": "rate_limit_exceeded"}})
    )
    with pytest.raises(ProviderError) as exc:
        [d async for d in adapter.stream(req())]
    assert exc.value.kind == "rate_limited"


async def test_health_never_touches_the_network(adapter: OpenAIAdapter) -> None:
    with respx.mock(assert_all_called=False):  # any request would raise: nothing is mocked
        assert (await adapter.health()).ok is True


def test_tool_name_mapping_round_trips() -> None:
    assert wire_tool_name("places.search") == "places__search"
    assert internal_tool_name("places__search") == "places.search"


def test_strictify_sets_additional_properties_and_required_recursively() -> None:
    class Inner(BaseModel):
        a: int = 1

    class Outer(BaseModel):
        inner: Inner
        names: list[str] = []

    out: Any = strictify_schema(Outer.model_json_schema())
    assert out["additionalProperties"] is False and out["required"] == ["inner", "names"]
    assert out["$defs"]["Inner"]["additionalProperties"] is False
    assert out["$defs"]["Inner"]["required"] == ["a"]


def test_strictify_drops_defaults_and_ref_siblings_but_keeps_property_names() -> None:
    # OpenAI 400: "$ref cannot have keywords {'default'}" (first real-key run, 2026-12-16).
    class Inner(BaseModel):
        kind: str = "none"

    class Outer(BaseModel):
        location: Inner = Inner()
        default: int = 3  # a property *named* default must survive

    out: Any = strictify_schema(Outer.model_json_schema())
    props = out["properties"]
    assert props["location"] == {"$ref": "#/$defs/Inner"}
    assert "default" in props and "default" not in props["default"]
    assert "default" not in out["$defs"]["Inner"]["properties"]["kind"]
    assert out["required"] == ["location", "default"]
