"""AiError, exception handlers and the error body (spec section 10)."""

from __future__ import annotations

import logging
from typing import cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.contracts.errors import ErrorBody
from app.core.auth import AssertionInvalid

log = logging.getLogger(__name__)


class AiError(Exception):
    def __init__(self, code: str, http_status: int, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.http_status = http_status
        self.message = message


def error_response(code: str, status: int, message: str) -> JSONResponse:
    body = ErrorBody(code=code, message=message)
    return JSONResponse(status_code=status, content=body.model_dump(by_alias=True))


async def _ai_error(_: Request, exc: Exception) -> JSONResponse:
    err = cast(AiError, exc)
    return error_response(err.code, err.http_status, err.message)


async def _assertion_invalid(_: Request, exc: Exception) -> JSONResponse:
    reason = cast(AssertionInvalid, exc).reason
    # The reason is for the log only. NestJS maps this code to 502 and an alert.
    log.warning(
        "assertion rejected", extra={"fields": {"event": "auth.rejected", "reason": reason}}
    )
    return error_response("AI_UNAUTHENTICATED", 401, "Unauthenticated")


async def _validation(_: Request, exc: Exception) -> JSONResponse:
    # A bug on the NestJS side (it validated already); never a user-facing error.
    return error_response("AI_INVALID_REQUEST", 422, "Invalid request")


async def _http(_: Request, exc: Exception) -> JSONResponse:
    status = cast(StarletteHTTPException, exc).status_code
    return error_response("AI_INVALID_REQUEST", status, "Invalid request")


async def _unknown(_: Request, exc: Exception) -> JSONResponse:
    log.error("unhandled exception", exc_info=exc, extra={"fields": {"event": "error.unhandled"}})
    # No stack trace and no inner message in the body.
    return error_response("AI_INTERNAL", 500, "Internal error")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AiError, _ai_error)
    app.add_exception_handler(AssertionInvalid, _assertion_invalid)
    app.add_exception_handler(RequestValidationError, _validation)
    app.add_exception_handler(StarletteHTTPException, _http)
    app.add_exception_handler(Exception, _unknown)
