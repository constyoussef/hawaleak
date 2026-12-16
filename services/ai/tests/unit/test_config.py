from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.config import Settings
from tests.conftest import SECRET

BASE = {"AI_SERVICE_SECRET": SECRET, "AI_DATABASE_URL": "postgresql://u:p@h/db"}


def build(monkeypatch: pytest.MonkeyPatch, **env: str) -> Settings:
    import os

    for key in list(os.environ):
        if key.startswith(("AI_", "SENTRY_", "OTEL_")):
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
    assert s.AI_MAX_RUN_COST_MICROS == 50000
    assert s.AI_MAX_USER_DAILY_COST_MICROS == 500000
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
