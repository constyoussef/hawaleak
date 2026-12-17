from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.config import Settings
from tests.conftest import SECRET

BASE = {"AI_SERVICE_SECRET": SECRET, "AI_DATABASE_URL": "postgresql://u:p@h/db"}


def build(monkeypatch: pytest.MonkeyPatch, **env: str) -> Settings:
    import os

    for key in list(os.environ):
        if key.startswith(("AI_", "SENTRY_", "OTEL_", "OPENAI_")):
            monkeypatch.delenv(key)
    for key, value in {**BASE, **env}.items():
        monkeypatch.setenv(key, value)
    return Settings()  # type: ignore[call-arg]


def test_defaults_match_the_readme(monkeypatch: pytest.MonkeyPatch) -> None:
    s = build(monkeypatch)
    assert s.AI_REDIS_URL == "redis://redis:6379/0"
    assert s.AI_API_BASE_URL == "http://api:4700"
    assert s.AI_MAX_PLANNING_ITERATIONS == 5
    assert s.AI_MAX_TOOL_CALLS == 12
    assert s.AI_MAX_PARALLEL_TOOLS == 4
    assert s.AI_RUN_DEADLINE_S == 40
    assert s.AI_TOOL_MAX_RETRIES == 2
    assert s.AI_MAX_ACTIVE_RUNS_PER_USER == 2
    assert s.AI_MAX_ACTIVE_RUNS == 20
    assert s.AI_MAX_INPUT_TOKENS == 60000
    assert s.AI_MAX_OUTPUT_TOKENS == 4000
    # Budget decided 2026-12-16 (founder): OpenAI, $5 per month in total.
    assert s.AI_MAX_RUN_COST_MICROS == 10000
    assert s.AI_MAX_USER_DAILY_COST_MICROS == 50000
    assert s.AI_MAX_GLOBAL_DAILY_COST_MICROS == 160000
    assert s.AI_PROVIDER_PRIMARY == "fake"
    assert s.OPENAI_API_KEY is None
    assert s.OPENAI_BASE_URL == "https://api.openai.com/v1"
    assert s.AI_MAX_USER_DAILY_MESSAGES == 100
    assert s.AI_EVENT_TTL_S == 900
    assert s.AI_TOOLS_SECRET is None
    assert s.shutdown_grace_s == 45.0


def test_env_overrides_and_ignores_unknown(monkeypatch: pytest.MonkeyPatch) -> None:
    s = build(monkeypatch, AI_MAX_TOOL_CALLS="7", AI_RUN_DEADLINE_S="30", UNRELATED="x")
    assert s.AI_MAX_TOOL_CALLS == 7
    assert s.shutdown_grace_s == 35.0


def test_missing_required_secret_fails_fast(monkeypatch: pytest.MonkeyPatch) -> None:
    build(monkeypatch)
    monkeypatch.delenv("AI_SERVICE_SECRET")
    with pytest.raises(ValidationError):
        Settings()  # type: ignore[call-arg]


def test_missing_database_url_fails_fast(monkeypatch: pytest.MonkeyPatch) -> None:
    build(monkeypatch)
    monkeypatch.delenv("AI_DATABASE_URL")
    with pytest.raises(ValidationError):
        Settings()  # type: ignore[call-arg]


def test_short_secret_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError, match="at least 32"):
        build(monkeypatch, AI_SERVICE_SECRET="short")


def test_tools_secret_must_differ(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError, match="must differ"):
        build(monkeypatch, AI_TOOLS_SECRET=SECRET)


def test_empty_tools_secret_means_unset(monkeypatch: pytest.MonkeyPatch) -> None:
    assert build(monkeypatch, AI_TOOLS_SECRET="").AI_TOOLS_SECRET is None


def test_limit_ranges_are_checked(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError):
        build(monkeypatch, AI_MAX_TOOL_CALLS="0")


def test_secrets_are_not_in_repr(monkeypatch: pytest.MonkeyPatch) -> None:
    assert SECRET not in repr(build(monkeypatch))


OPENAI = {
    "AI_PROVIDER_PRIMARY": "openai",
    "OPENAI_API_KEY": "sk-test-0000",
    "AI_MODEL_SMALL": "m-small",
    "AI_MODEL_LARGE": "m-large",
    "AI_MODEL_FALLBACK": "m-fb",
    "AI_MODEL_PRICES": (
        '{"m-small":{"input_micros_per_mtok":1,"output_micros_per_mtok":2},'
        '"m-large":{"input_micros_per_mtok":3,"output_micros_per_mtok":4,"as_of":"2026-12-16"},'
        '"m-fb":{"input_micros_per_mtok":5,"output_micros_per_mtok":6,"cached_input_micros_per_mtok":1}}'
    ),
}


def test_openai_config_parses_models_and_prices(monkeypatch: pytest.MonkeyPatch) -> None:
    s = build(monkeypatch, **OPENAI)
    assert s.AI_MODEL_LARGE == "m-large"
    assert s.AI_MODEL_PRICES["m-fb"].cached_input_micros_per_mtok == 1
    assert s.AI_MODEL_PRICES["m-large"].as_of == "2026-12-16"
    assert "sk-test-0000" not in repr(s)  # the key is a SecretStr


@pytest.mark.parametrize("drop", ["OPENAI_API_KEY", "AI_MODEL_SMALL", "AI_MODEL_LARGE"])
def test_openai_needs_key_and_models(monkeypatch: pytest.MonkeyPatch, drop: str) -> None:
    env = {k: v for k, v in OPENAI.items() if k != drop}
    with pytest.raises(ValidationError):
        build(monkeypatch, **env)


def test_openai_needs_a_price_for_every_model(monkeypatch: pytest.MonkeyPatch) -> None:
    env = {
        **OPENAI,
        "AI_MODEL_PRICES": '{"m-small":{"input_micros_per_mtok":1,"output_micros_per_mtok":2}}',
    }
    with pytest.raises(ValidationError, match="no price"):
        build(monkeypatch, **env)


def test_fake_provider_is_refused_in_production(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError, match="fake"):
        build(monkeypatch, SENTRY_ENVIRONMENT="production")
    build(monkeypatch, SENTRY_ENVIRONMENT="development")


def test_unknown_provider_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValidationError, match="unknown provider"):
        build(monkeypatch, AI_PROVIDER_PRIMARY="acme")


def test_env_example_openai_block_is_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    """The commented example in .env.example must parse, so an operator can paste it."""
    from pathlib import Path

    lines = (Path(__file__).resolve().parents[2] / ".env.example").read_text().splitlines()
    env = {}
    for line in lines:
        for name in ("AI_MODEL_SMALL", "AI_MODEL_LARGE", "AI_MODEL_FALLBACK", "AI_MODEL_PRICES"):
            if line.startswith(f"# {name}="):
                env[name] = line.split("=", 1)[1]
    assert set(env) == {"AI_MODEL_SMALL", "AI_MODEL_LARGE", "AI_MODEL_FALLBACK", "AI_MODEL_PRICES"}
    s = build(monkeypatch, AI_PROVIDER_PRIMARY="openai", OPENAI_API_KEY="sk-test-0000", **env)
    assert s.AI_MODEL_PRICES["gpt-5.4-nano"].output_micros_per_mtok == 1_250_000
