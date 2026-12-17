"""The error envelope: `{ "code": "...", "message": "..." }` (spec section 6)."""

from __future__ import annotations

from app.contracts.base import ContractModel


class ErrorBody(ContractModel):
    code: str
    message: str
