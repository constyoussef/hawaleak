"""Pricing, the fake provider, and the factory."""

from __future__ import annotations

from datetime import date

import httpx
import pytest
from pydantic import BaseModel

from app.contracts.tools import ToolCall
from app.providers.adapters.openai import OpenAIAdapter
from app.providers.base import (
    ChatMessage,
    ChatRequest,
    ProviderError,
    StructuredRequest,
    Usage,
)
from app.providers.factory import build_price_table, build_router
from app.providers.fake import FakeProvider, ScriptedTurn
from app.providers.pricing import (
    ModelPrice,
    PriceTable,
    affordable_output_tokens,
    cost_micros,
    estimate_cost_micros,
)
from tests.unit.test_config import OPENAI, build


def req(**kw: object) -> ChatRequest:
    return ChatRequest(
        messages=[ChatMessage(role="user", content="hi")], max_output_tokens=10, **kw
    )  # type: ignore[arg-type]


def test_cost_is_rounded_up_to_whole_micros() -> None:
    price = ModelPrice(input_micros_per_mtok=200_000, output_micros_per_mtok=1_250_000)
    assert cost_micros(price, Usage(input_tokens=1, output_tokens=0)) == 1  # 0.2 micro -> 1
    assert cost_micros(price, Usage(input_tokens=1_000_000, output_tokens=1_000_000)) == 1_450_000
    assert cost_micros(price, Usage(input_tokens=0, output_tokens=0)) == 0


def test_cached_input_uses_the_cached_rate_when_given() -> None:
    price = ModelPrice(
        input_micros_per_mtok=1_000_000,
        output_micros_per_mtok=0,
        cached_input_micros_per_mtok=100_000,
    )
    usage = Usage(input_tokens=1000, output_tokens=0, cached_input_tokens=500)
    assert cost_micros(price, usage) == 500 + 50
    no_cached = ModelPrice(input_micros_per_mtok=1_000_000, output_micros_per_mtok=0)
    assert cost_micros(no_cached, usage) == 1000


def test_affordable_output_never_costs_more_than_the_budget() -> None:
    price = ModelPrice(input_micros_per_mtok=300_000, output_micros_per_mtok=1_250_000)
    for budget in (0, 1, 10, 777, 10_000):
        n = affordable_output_tokens(price, 400, budget)
        if n:
            assert estimate_cost_micros(price, 400, n) <= budget
            assert estimate_cost_micros(price, 400, n + 1) >= estimate_cost_micros(price, 400, n)


def test_price_table_lookup_and_missing_price() -> None:
    price = ModelPrice(input_micros_per_mtok=1, output_micros_per_mtok=1)
    table = PriceTable({"openai/m1": price, "m2": price})
    assert table.get("openai", "m1") is price and table.get("openai", "m2") is price
    with pytest.raises(KeyError):
        table.get("openai", "unpriced")
    assert table.get("fake", "anything").input_micros_per_mtok == 0  # the fake provider is free


async def test_fake_provider_follows_its_script_and_records_calls() -> None:
    tc = ToolCall(call_id="1", name="a.b", arguments={})
    p = FakeProvider(
        [
            ScriptedTurn(text="one"),
            ScriptedTurn(tool_calls=[tc]),
            ScriptedTurn(task="judge", text="j"),
        ]
    )
    assert (await p.chat(req(task="plan"))).text == "one"
    second = await p.chat(req(task="plan"))
    assert second.tool_calls == [tc] and second.finish_reason == "tool_calls"
    assert (await p.chat(req(task="judge"))).text == "j"
    assert len(p.calls) == 3
    with pytest.raises(ProviderError):
        await p.chat(req())  # script exhausted


async def test_fake_provider_failures_delays_and_counts() -> None:
    p = FakeProvider(
        [
            ScriptedTurn(error="rate_limited", retry_after_s=1.0),
            ScriptedTurn(delay_s=5, text="slow"),
            ScriptedTurn(text="x", usage=Usage(input_tokens=7, output_tokens=9)),
        ]
    )
    with pytest.raises(ProviderError) as e:
        await p.chat(req())
    assert e.value.kind == "rate_limited" and e.value.retry_after_s == 1.0
    with pytest.raises(ProviderError) as t:
        await p.chat(req(timeout_s=0.05))
    assert t.value.kind == "timeout"
    out = await p.chat(req())
    assert (out.usage.input_tokens, out.usage.output_tokens) == (7, 9)


class Out(BaseModel):
    n: int


async def test_fake_structured_validates_and_repairs() -> None:
    p = FakeProvider([ScriptedTurn(structured={"n": "oops"}), ScriptedTurn(structured={"n": 2})])
    out = await p.structured(StructuredRequest[Out](chat=req(), output_model=Out))
    assert out.value.n == 2 and out.repaired
    bad = FakeProvider([ScriptedTurn(text="x"), ScriptedTurn(text="y")])
    with pytest.raises(ProviderError) as e:
        await bad.structured(StructuredRequest[Out](chat=req(), output_model=Out))
    assert e.value.kind == "bad_output"


async def test_fake_stream_order_text_then_tool_calls_usage_done() -> None:
    tc = ToolCall(call_id="1", name="a.b", arguments={})
    p = FakeProvider([ScriptedTurn(stream_chunks=["a", "b"], tool_calls=[tc])])
    kinds = [d.kind async for d in p.stream(req())]
    assert kinds == ["text", "text", "tool_call", "usage", "done"]


async def test_fake_provider_repeat_last_loops() -> None:
    p = FakeProvider([ScriptedTurn(text="again")], repeat_last=True)
    assert [(await p.chat(req())).text for _ in range(3)] == ["again"] * 3


async def test_factory_builds_openai_router_from_settings_without_network(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    s = build(monkeypatch, **OPENAI)
    async with httpx.AsyncClient() as http:
        router = build_router(s, http)
        assert isinstance(router._adapters["openai"], OpenAIAdapter)  # noqa: SLF001
        assert [r.model for r in router.routes_for("large")] == ["m-large", "m-fb"]
        assert router.routes_for("small")[0].model == "m-small"


def test_stale_prices_log_a_warning(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    s = build(monkeypatch, **OPENAI)
    with caplog.at_level("WARNING"):
        build_price_table(s, today=date(2027, 6, 1))
    assert any("price is old" in r.message for r in caplog.records)


async def test_fake_provider_in_service_mode_answers_by_itself_after_the_delay() -> None:
    """`AI_FAKE_AUTO_DELAY_S` (the load test): no script, the intent is the message itself."""
    import time

    from app.config import Settings
    from app.providers.base import ChatMessage, ChatRequest, StructuredRequest
    from app.providers.factory import build_adapters
    from app.runtime.intent import IntentFrame

    http = httpx.AsyncClient()
    try:
        settings = Settings(  # type: ignore[call-arg]
            AI_SERVICE_SECRET="s" * 40,
            AI_DATABASE_URL="postgresql://u:p@localhost/db",
            AI_FAKE_AUTO_DELAY_S=0.05,
        )
        fake = build_adapters(settings, http)["fake"]
        chat = ChatRequest(
            messages=[ChatMessage(role="user", content="locale: ar\nmessage:\nورق وقلم")],
            max_output_tokens=100,
            task="intent",
        )
        t0 = time.monotonic()
        res = await fake.structured(
            StructuredRequest[IntentFrame](chat=chat, output_model=IntentFrame)
        )
        assert time.monotonic() - t0 >= 0.05
        assert (
            res.value.needs[0].text_normalised == "ورق وقلم" and res.value.request_kind == "search"
        )
        answer = await fake.chat(chat.model_copy(update={"task": "answer"}))
        assert answer.text == "ok"
    finally:
        await http.aclose()
    # without the setting a scripted provider still refuses to invent an answer
    with pytest.raises(ProviderError):
        await FakeProvider().chat(chat)
