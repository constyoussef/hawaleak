"""`contracts/schema.json` is committed and must match the Pydantic models."""

from __future__ import annotations

import json

from app.contracts.export import SCHEMA_PATH, build_schema, main, render


def test_committed_schema_is_current() -> None:
    assert SCHEMA_PATH.read_text(encoding="utf-8") == render(), (
        "contracts/schema.json is stale: run `uv run python -m app.contracts.export`"
    )
    assert main(["--check"]) == 0


def test_shape_is_stable_camel_case_and_complete() -> None:
    schema = build_schema()
    assert list(schema) and set(schema) == {
        "version",
        "requests",
        "responses",
        "events",
        "eventPayloads",
        "parts",
        "partPayloads",
        "$defs",
    }
    assert set(schema["events"]) == {
        "run.started",
        "agent.thinking",
        "tool.started",
        "tool.completed",
        "message.delta",
        "workspace.updated",
        "approval.required",
        "run.completed",
        "run.failed",
        "heartbeat",
    }
    defs = schema["$defs"]
    for section in ("requests", "responses", "events", "parts", "partPayloads"):
        for ref in schema[section].values():
            assert ref["$ref"].removeprefix("#/$defs/") in defs
    assert "runId" in defs["StartRunIn"]["properties"]
    assert "toolTokenExp" in defs["StartRunIn"]["properties"]
    assert "run_id" not in json.dumps(defs)  # camelCase everywhere
    assert render() == render()  # deterministic


def test_retry_after_for_429s() -> None:
    from datetime import UTC, datetime

    from app.api.errors import retry_after_s

    assert retry_after_s("AI_TOO_MANY_ACTIVE_RUNS") == 5
    assert retry_after_s("AI_BUDGET_EXCEEDED", datetime(2026, 12, 17, 23, 0, tzinfo=UTC)) == 3600
