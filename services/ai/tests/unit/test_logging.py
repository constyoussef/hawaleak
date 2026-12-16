from __future__ import annotations

import io
import json
import logging

from app.contracts.base import ContractModel
from app.contracts.errors import ErrorBody
from app.core.logging import ContextFilter, JsonFormatter, bind_context


def make_logger() -> tuple[logging.Logger, io.StringIO]:
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter())
    handler.addFilter(ContextFilter())
    logger = logging.getLogger("test.json")
    logger.handlers[:] = [handler]
    logger.propagate = False
    logger.setLevel(logging.DEBUG)
    return logger, stream


def test_json_line_carries_context_fields() -> None:
    logger, stream = make_logger()
    with bind_context(request_id="req-1", conversation_id="conv-1", run_id="run-1"):
        logger.info("hello", extra={"fields": {"event": "run.state", "latencyMs": 12}})
    line = json.loads(stream.getvalue())
    assert line["msg"] == "hello"
    assert line["level"] == "info"
    assert line["service"] == "ai"
    assert line["requestId"] == "req-1"
    assert line["conversationId"] == "conv-1"
    assert line["runId"] == "run-1"
    assert line["event"] == "run.state"
    assert line["latencyMs"] == 12
    assert line["ts"].endswith("+00:00")


def test_context_is_restored_and_absent_ids_are_omitted() -> None:
    logger, stream = make_logger()
    with bind_context(request_id="req-1"):
        with bind_context(run_id="run-9"):
            logger.info("inner")
        logger.info("outer")
    logger.info("none")
    inner, outer, none = (json.loads(x) for x in stream.getvalue().splitlines())
    assert inner["requestId"] == "req-1" and inner["runId"] == "run-9"
    assert outer["requestId"] == "req-1" and "runId" not in outer
    assert "requestId" not in none


def test_forbidden_fields_are_dropped() -> None:
    logger, stream = make_logger()
    logger.info(
        "x",
        extra={
            "fields": {
                "text": "hi",
                "lat": 1.0,
                "lng": 2.0,
                "phone": "1",
                "authorization": "t",
                "content": "c",
                "ok": 1,
            }
        },
    )
    line = json.loads(stream.getvalue())
    assert line["ok"] == 1
    for key in ("text", "lat", "lng", "phone", "authorization", "content"):
        assert key not in line


def test_exceptions_are_serialised_on_one_line() -> None:
    logger, stream = make_logger()
    try:
        raise ValueError("boom")
    except ValueError:
        logger.exception("failed")
    assert "ValueError: boom" in json.loads(stream.getvalue())["exc"]
    assert len(stream.getvalue().splitlines()) == 1


def test_arabic_is_not_escaped() -> None:
    logger, stream = make_logger()
    logger.info("بنفهم طلبك")
    assert "بنفهم طلبك" in stream.getvalue()


def test_contract_model_is_camel_case_on_the_wire() -> None:
    class Sample(ContractModel):
        run_id: str
        tool_token_exp: int

    sample = Sample(runId="r", toolTokenExp=1)
    assert sample.model_dump(by_alias=True) == {"runId": "r", "toolTokenExp": 1}
    assert Sample(run_id="r", tool_token_exp=1).run_id == "r"  # populate_by_name
    assert ErrorBody(code="AI_INTERNAL", message="m").model_dump(by_alias=True) == {
        "code": "AI_INTERNAL",
        "message": "m",
    }
