"""Build the router from settings (the only place config meets provider code)."""

from __future__ import annotations

import logging
from datetime import date

import httpx

from app.config import Settings
from app.providers.adapters.openai import OpenAIAdapter
from app.providers.base import ProviderAdapter
from app.providers.fake import FakeProvider
from app.providers.pricing import PriceTable
from app.providers.router import ModelRouter, ModelRoutes

log = logging.getLogger(__name__)
PRICE_STALE_DAYS = 90  # agent-runtime.md 9.3: warn when a price is older than this


def build_adapters(settings: Settings, http: httpx.AsyncClient) -> dict[str, ProviderAdapter]:
    adapters: dict[str, ProviderAdapter] = {}
    wanted = {settings.AI_PROVIDER_PRIMARY, settings.AI_PROVIDER_FALLBACK} - {None}
    if "fake" in wanted:
        adapters["fake"] = FakeProvider(auto_delay_s=settings.AI_FAKE_AUTO_DELAY_S)
    if "openai" in wanted:
        assert settings.OPENAI_API_KEY is not None  # Settings validated it  # noqa: S101
        adapters["openai"] = OpenAIAdapter(
            settings.OPENAI_API_KEY, http, base_url=settings.OPENAI_BASE_URL
        )
    return adapters


def build_routes(settings: Settings) -> ModelRoutes:
    small = settings.AI_MODEL_SMALL or "fake-small"
    large = settings.AI_MODEL_LARGE or "fake-large"
    return ModelRoutes(
        primary_provider=settings.AI_PROVIDER_PRIMARY,
        small=small,
        large=large,
        fallback_provider=settings.AI_PROVIDER_FALLBACK,
        fallback_model=settings.AI_MODEL_FALLBACK,
    )


def build_price_table(settings: Settings, *, today: date | None = None) -> PriceTable:
    today = today or date.today()
    for model, price in settings.AI_MODEL_PRICES.items():
        if price.as_of:
            try:
                age = (today - date.fromisoformat(price.as_of)).days
            except ValueError:
                continue
            if age > PRICE_STALE_DAYS:
                log.warning(
                    "model price is old",
                    extra={"fields": {"event": "pricing.stale", "model": model, "ageDays": age}},
                )
    # The fake provider is free unless a test or a dev env prices it; openai needs a price.
    return PriceTable(dict(settings.AI_MODEL_PRICES))


def build_router(settings: Settings, http: httpx.AsyncClient) -> ModelRouter:
    return ModelRouter(
        build_adapters(settings, http),
        build_routes(settings),
        build_price_table(settings),
        provider_timeout_s=settings.AI_PROVIDER_TIMEOUT_S,
    )
