"""Prices and cost estimates in USD micro-units (agent-runtime.md 9.3).

Prices are CONFIG (`AI_MODEL_PRICES`), never code: this module has no price in it. The
founder or operator copies them from the vendor's page when a model is added.
"""

from __future__ import annotations

import math

from pydantic import BaseModel, ConfigDict, Field

from app.providers.base import ChatRequest, Usage

# Conservative: one token per 2 characters is an upper bound for Arabic and English text.
CHARS_PER_TOKEN = 2
PER_MESSAGE_OVERHEAD_TOKENS = 8


class ModelPrice(BaseModel):
    model_config = ConfigDict(frozen=True)

    input_micros_per_mtok: int = Field(ge=0)  # USD micro-units per 1,000,000 input tokens
    output_micros_per_mtok: int = Field(ge=0)
    cached_input_micros_per_mtok: int | None = Field(default=None, ge=0)
    as_of: str | None = None  # YYYY-MM-DD the operator read it; old prices log a warning


FREE = ModelPrice(input_micros_per_mtok=0, output_micros_per_mtok=0)


def estimate_input_tokens(req: ChatRequest) -> int:
    """Upper-bound estimate of the prompt size, used only to reserve budget before a call."""
    chars = 0
    for m in req.messages:
        chars += len(m.content) + PER_MESSAGE_OVERHEAD_TOKENS * CHARS_PER_TOKEN
        for tc in m.tool_calls:
            chars += len(tc.name) + len(str(tc.arguments))
    for t in req.tools:
        chars += len(t.name) + len(t.description) + len(str(t.input_json_schema))
    return math.ceil(chars / CHARS_PER_TOKEN)


class PriceTable:
    def __init__(
        self, prices: dict[str, ModelPrice], *, free_providers: frozenset[str] = frozenset({"fake"})
    ) -> None:
        self._prices = prices
        self._free = free_providers  # providers that cost nothing unless a price says otherwise

    def get(self, provider: str, model: str) -> ModelPrice:
        found = self._prices.get(f"{provider}/{model}") or self._prices.get(model)
        if found is not None:
            return found
        if provider in self._free:
            return FREE
        raise KeyError(f"no price configured for {provider}/{model}")

    def cost_micros(self, provider: str, model: str, usage: Usage) -> int:
        return cost_micros(self.get(provider, model), usage)


def cost_micros(price: ModelPrice, usage: Usage) -> int:
    cached = min(usage.cached_input_tokens, usage.input_tokens)
    fresh = usage.input_tokens - cached
    cached_rate = (
        price.cached_input_micros_per_mtok
        if price.cached_input_micros_per_mtok is not None
        else price.input_micros_per_mtok
    )
    total = (
        fresh * price.input_micros_per_mtok
        + cached * cached_rate
        + usage.output_tokens * price.output_micros_per_mtok
    )
    return -(-total // 1_000_000)  # ceiling, integer micros


def estimate_cost_micros(price: ModelPrice, input_tokens: int, max_output_tokens: int) -> int:
    """Worst case for one call: all input fresh, every output token used."""
    return cost_micros(price, Usage(input_tokens=input_tokens, output_tokens=max_output_tokens))


def affordable_output_tokens(price: ModelPrice, input_tokens: int, budget_micros: int) -> int:
    """How many output tokens fit in `budget_micros` after the input is paid for."""
    input_cost = cost_micros(price, Usage(input_tokens=input_tokens, output_tokens=0))
    left = budget_micros - input_cost
    if left <= 0:
        return 0
    if price.output_micros_per_mtok == 0:
        return 10**9
    return (left * 1_000_000) // price.output_micros_per_mtok
