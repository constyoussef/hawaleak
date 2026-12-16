"""AiError: the one error type that becomes an HTTP error body (spec section 10).

Lives in `core` so the runtime can raise it without importing `api`.
"""

from __future__ import annotations


class AiError(Exception):
    def __init__(self, code: str, http_status: int, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.http_status = http_status
        self.message = message
