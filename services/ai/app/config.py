"""Settings from the environment (fastapi-service-specification.md section 5).

Names are the README canonical core's. `Settings()` is built once in the
lifespan, so a bad or missing value stops the process at startup.
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.providers.pricing import ModelPrice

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

    # Providers (Phase 2). `fake` is for tests and local dev; `openai` is the real adapter
    # (founder decision 2026-12-16). Model ids and prices are config, never code.
    AI_PROVIDER_PRIMARY: str = "fake"
    AI_PROVIDER_FALLBACK: str | None = None
    OPENAI_API_KEY: SecretStr | None = None
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    AI_MODEL_SMALL: str | None = None  # routine steps (intent, judge, later plan iterations)
    AI_MODEL_LARGE: str | None = None  # first plan and the answer
    AI_MODEL_FALLBACK: str | None = None  # used when the primary route fails
    # JSON: {"<model-id>": {"input_micros_per_mtok": N, "output_micros_per_mtok": N,
    #                       "cached_input_micros_per_mtok": N?, "as_of": "YYYY-MM-DD"?}}
    AI_MODEL_PRICES: dict[str, ModelPrice] = Field(default_factory=dict)
    AI_PROVIDER_TIMEOUT_S: float = Field(15.0, gt=0, le=60)
    # Load test only: the `fake` provider answers by itself after this many seconds per model
    # call. Unset (the default) means the fake provider needs a script, as in the tests.
    AI_FAKE_AUTO_DELAY_S: float | None = Field(None, ge=0, le=30)
    # Phase 3: write the intro sentence with the answer-tier model. Off by default (the template
    # text is free); the intent call is the only model call of a normal run.
    AI_ANSWER_WITH_MODEL: bool = False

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
    # Budget decided 2026-12-16 (founder): OpenAI, $5 per month in total.
    # 160000 micros/day x 31 days = $4.96 <= $5.
    AI_MAX_RUN_COST_MICROS: int = Field(10000, ge=0)  # $0.01
    AI_MAX_USER_DAILY_COST_MICROS: int = Field(50000, ge=0)  # $0.05
    AI_MAX_GLOBAL_DAILY_COST_MICROS: int = Field(160000, ge=0)  # $0.16
    AI_MAX_USER_DAILY_MESSAGES: int = Field(100, ge=1)
    AI_EVENT_TTL_S: int = Field(900, ge=1)
    # Phase 4: one SSE heartbeat after this many seconds of silence (README: 15). Tests lower it.
    AI_SSE_HEARTBEAT_S: float = Field(15.0, ge=0.05, le=60)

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

    @model_validator(mode="after")
    def _providers_are_usable(self) -> Settings:
        names = {self.AI_PROVIDER_PRIMARY, self.AI_PROVIDER_FALLBACK} - {None}
        if "fake" in names and self.SENTRY_ENVIRONMENT == "production":
            raise ValueError("the fake provider is refused when SENTRY_ENVIRONMENT=production")
        unknown = names - {"fake", "openai"}
        if unknown:
            raise ValueError(f"unknown provider(s): {sorted(str(n) for n in unknown)}")
        if "openai" in names:
            if self.OPENAI_API_KEY is None or not self.OPENAI_API_KEY.get_secret_value():
                raise ValueError("OPENAI_API_KEY is required when the openai provider is used")
            if not (self.AI_MODEL_SMALL and self.AI_MODEL_LARGE):
                raise ValueError("AI_MODEL_SMALL and AI_MODEL_LARGE are required for openai")
            wanted = {self.AI_MODEL_SMALL, self.AI_MODEL_LARGE}
            if self.AI_MODEL_FALLBACK:
                wanted.add(self.AI_MODEL_FALLBACK)
            missing = sorted(m for m in wanted if m not in self.AI_MODEL_PRICES)
            if missing:
                raise ValueError(f"AI_MODEL_PRICES has no price for: {missing}")
        return self

    @field_validator("OPENAI_API_KEY", mode="before")
    @classmethod
    def _empty_key_is_unset(cls, value: object) -> object:
        return None if value == "" else value

    @property
    def shutdown_grace_s(self) -> float:
        # Run deadline plus a margin. Compose stop_grace_period must be larger.
        return float(self.AI_RUN_DEADLINE_S) + 5.0
