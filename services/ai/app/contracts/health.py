"""Health endpoint bodies."""

from __future__ import annotations

from typing import Literal

from app.contracts.base import ContractModel


class HealthOut(ContractModel):
    status: Literal["ok"] = "ok"


class ReadyOut(ContractModel):
    db: bool
    redis: bool
    accepting: bool
