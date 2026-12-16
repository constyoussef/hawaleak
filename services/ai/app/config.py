"""Settings from the environment (fastapi-service-specification.md section 5).

Names are the README canonical core's. `Settings()` is built once in the
lifespan, so a bad or missing value stops the process at startup.
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="", extra="ignore", case_sensitive=True)

    # Service trust (README: Service-to-service trust)
    AI_SERVICE_SECRET: SecretStr
    # Only needed to read `exp` of a tool token (later phase); may stay unset.
    AI_TOOLS_SECRET: SecretStr | None = None

    # Data
    AI_DATABASE_URL: SecretStr
    AI_REDIS_URL: str = "redis://redis:6379/0"
    AI_API_BASE_URL: str = "http://api:4700"

    # Providers. Phase 1 has no provider code; "fake" is the README's test value.
    AI_PROVIDER_PRIMARY: str = "fake"
    AI_PROVIDER_FALLBACK: str | None = None

    # Limits (README: Limits). Enforced from Phase 2; parsed and range-checked now.
    AI_MAX_PLANNING_ITERATIONS: int = Field(5, ge=1, le=10)
    AI_MAX_TOOL_CALLS: int = Field(12, ge=1, le=40)
    AI_MAX_PARALLEL_TOOLS: int = Field(4, ge=1, le=8)
    AI_RUN_DEADLINE_S: int = Field(40, ge=5, le=120)
    AI_TOOL_MAX_RETRIES: int = Field(2, ge=0, le=4)
    AI_MAX_ACTIVE_RUNS_PER_USER: int = Field(2, ge=1)
    AI_MAX_ACTIVE_RUNS: int = Field(20, ge=1)
    AI_MAX_INPUT_TOKENS: int = Field(60000, ge=1)
    AI_MAX_OUTPUT_TOKENS: int = Field(4000, ge=1)
    AI_MAX_RUN_COST_MICROS: int = Field(50000, ge=0)
    AI_MAX_USER_DAILY_COST_MICROS: int = Field(500000, ge=0)
    AI_MAX_GLOBAL_DAILY_COST_MICROS: int | None = Field(None, ge=0)
    AI_MAX_USER_DAILY_MESSAGES: int = Field(100, ge=1)
    AI_EVENT_TTL_S: int = Field(900, ge=1)

    # Observability. Sentry and OpenTelemetry are no-op hooks in Phase 1.
    AI_SENTRY_DSN: str | None = None
    SENTRY_ENVIRONMENT: str = "development"
    SENTRY_RELEASE: str | None = None
    OTEL_EXPORTER_OTLP_ENDPOINT: str | None = None
    AI_LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    @field_validator("AI_SERVICE_SECRET")
    @classmethod
    def _secret_long_enough(cls, value: SecretStr) -> SecretStr:
        if len(value.get_secret_value()) < MIN_SECRET_LENGTH:
            raise ValueError(f"AI_SERVICE_SECRET must be at least {MIN_SECRET_LENGTH} characters")
        return value

    @field_validator("AI_TOOLS_SECRET", mode="before")
    @classmethod
    def _empty_tools_secret_is_unset(cls, value: object) -> object:
        # An empty `AI_TOOLS_SECRET=` line in an env file means "unset".
        return None if value == "" else value

    @model_validator(mode="after")
    def _secrets_differ(self) -> Settings:
        tools = self.AI_TOOLS_SECRET
        if (
            tools is not None
            and tools.get_secret_value() == self.AI_SERVICE_SECRET.get_secret_value()
        ):
            raise ValueError("AI_TOOLS_SECRET must differ from AI_SERVICE_SECRET")
        return self

    @property
    def shutdown_grace_s(self) -> float:
        # Run deadline plus a margin. Compose stop_grace_period must be larger.
        return float(self.AI_RUN_DEADLINE_S) + 5.0
