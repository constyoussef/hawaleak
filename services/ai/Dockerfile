# Hawaleak AI service. Build context is services/ai only (compose: build.context).
# Base image and uv are pinned by digest (chosen 2026-12-16); bump them on purpose.

# --- Stage 1: build the virtualenv with uv ---
FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS build
COPY --from=ghcr.io/astral-sh/uv:0.13.16@sha256:492bbd8e3e2c99944a4c1d7b27710e89394d969552b744997797029223094c09 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_NO_CACHE=1
WORKDIR /app
COPY pyproject.toml uv.lock ./
# The project is not a package (`package = false`): this installs the locked
# runtime dependencies only. No dev group, no compilers (all wheels).
RUN uv sync --frozen --no-dev
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini ./

# --- Stage 2: runtime, non-root ---
FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS runtime
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PATH="/app/.venv/bin:$PATH"
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin ai
WORKDIR /app
COPY --from=build --chown=10001:10001 /app /app
USER 10001
ARG SENTRY_RELEASE=""
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
EXPOSE 4710
# Liveness only (stdlib, so the image needs no curl). Compose repeats it.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:4710/healthz', timeout=2).status == 200 else 1)"]
# One worker on purpose (fastapi-service-specification.md section 9).
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "4710", "--workers", "1", "--timeout-graceful-shutdown", "45", "--no-server-header", "--no-access-log"]
