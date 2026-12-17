"""A full HTTP rig for the `/v1` routes: the real app on fakeredis, the in-memory run store, the
fake provider and a fake NestJS (respx). No network, no database, no real model."""

from __future__ import annotations

import json
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import Any

import fakeredis
import httpx
from httpx import ASGITransport, AsyncClient

from app.config import Settings
from app.container import Container
from app.core.ids import uuid7
from app.main import create_app
from app.persistence.memory import MemoryRunStore
from app.persistence.records import RunStore
from app.providers.fake import FakeProvider, ScriptedTurn
from app.providers.router import ModelRouter, ModelRoutes
from app.runtime.conversations import ConversationService
from app.runtime.factory import build_run_manager
from app.runtime.orchestrator import RunManager
from tests.conftest import SECRET, StubEngine, sign
from tests.discovery_helpers import FakeNest, category, intent, need, place
from tests.helpers import PRICES

USER = "ckuser0000000000000001"
OTHER = "ckuser0000000000000002"

GPS_BODY = {
    "mode": "gps",
    "lat": 30.0123,
    "lng": 31.0456,
    "accuracyM": 30,
    "capturedAt": "2026-12-17T10:00:00Z",
}


def run_body(
    text: str = "عايز قلم", *, run_id: str | None = None, location: dict[str, Any] | None = None
) -> dict[str, Any]:
    return {
        "runId": run_id or str(uuid7()),
        "text": text,
        "location": location or GPS_BODY,
        "clientContext": {"locale": "ar", "appVersion": "1.0.0"},
        "toolToken": "tool-token-abc",
        "toolTokenExp": 4_000_000_000,
    }


def headers(user: str = USER, *, key: str | None = None, **extra: str) -> dict[str, str]:
    out = {"Authorization": f"Bearer {sign(sub=user)}", "X-Request-Id": str(uuid.uuid4())}
    if key is not None:
        out["Idempotency-Key"] = key
    out.update(extra)
    return out


@dataclass
class SseEvent:
    id: str | None
    event: str
    data: dict[str, Any]


@dataclass
class Sse:
    raw: bytes
    events: list[SseEvent] = field(default_factory=list)

    @property
    def real(self) -> list[SseEvent]:
        return [e for e in self.events if e.event != "heartbeat"]

    @property
    def types(self) -> list[str]:
        return [e.event for e in self.real]

    @property
    def seqs(self) -> list[int]:
        return [int(e.data["seq"]) for e in self.real]


def parse_sse(raw: bytes) -> Sse:
    out = Sse(raw=raw)
    for block in raw.decode().split("\n\n"):
        lines = [ln for ln in block.split("\n") if ln and not ln.startswith(":")]
        if not lines or all(ln.startswith("retry:") for ln in lines):
            continue
        eid: str | None = None
        event = ""
        data = ""
        for ln in lines:
            name, _, value = ln.partition(": ")
            if name == "id":
                eid = value
            elif name == "event":
                event = value
            elif name == "data":
                data = value
        out.events.append(SseEvent(eid, event, json.loads(data)))
    return out


def stationery_nest() -> FakeNest:
    nest = FakeNest(categories=[category("stationery", "مكتبة", ["قرطاسية", "stationery"])])
    shop = place("place-stat-001", "مكتبة النور", cat="stationery", km=0.4, match="name")
    nest.search = {"قلم": [shop]}
    nest.nearby = {("stationery", 1.0): [shop]}
    return nest


def happy_script() -> list[ScriptedTurn]:
    return [intent(need("n1", "قلم", hints=["stationery"]))]


@dataclass
class ApiRig:
    client: AsyncClient
    store: MemoryRunStore | RunStore
    redis: fakeredis.FakeAsyncRedis
    manager: RunManager
    provider: FakeProvider
    nest: FakeNest
    settings: Settings

    async def new_conversation(self, user: str = USER, title: str | None = None) -> str:
        res = await self.client.post(
            "/v1/conversations", json={"title": title} if title else {}, headers=headers(user)
        )
        assert res.status_code == 201, res.text
        return str(res.json()["id"])

    async def post_run(
        self,
        conversation_id: str,
        *,
        user: str = USER,
        key: str | None = None,
        body: dict[str, Any] | None = None,
    ) -> httpx.Response:
        return await self.client.post(
            f"/v1/conversations/{conversation_id}/runs",
            json=body or run_body(),
            headers=headers(user, key=key or str(uuid.uuid4())),
        )

    async def run_and_read(
        self, conversation_id: str, *, user: str = USER, text: str = "عايز قلم"
    ) -> tuple[Sse, str]:
        body = run_body(text)
        res = await self.post_run(conversation_id, user=user, body=body)
        assert res.status_code == 200, res.text
        return parse_sse(res.content), str(body["runId"])


@asynccontextmanager
async def api_rig(
    script: list[ScriptedTurn] | None = None,
    *,
    nest: FakeNest | None = None,
    heartbeat_s: float = 15.0,
    store: MemoryRunStore | None = None,
    redis: fakeredis.FakeAsyncRedis | None = None,
    ttl_s: int = 900,
    **settings_extra: Any,
) -> AsyncIterator[ApiRig]:
    import respx

    from tests.helpers import _no_sleep  # type: ignore[attr-defined]

    nest = nest or stationery_nest()
    redis = redis or fakeredis.FakeAsyncRedis(decode_responses=True)
    store = store if store is not None else MemoryRunStore()
    settings = Settings(  # type: ignore[call-arg]
        AI_SERVICE_SECRET=SECRET,
        AI_DATABASE_URL="postgresql://u:p@localhost/db",
        AI_SSE_HEARTBEAT_S=heartbeat_s,
        AI_EVENT_TTL_S=ttl_s,
        **settings_extra,
    )
    provider = FakeProvider(script if script is not None else happy_script())
    router = ModelRouter(
        {"fake": provider},
        ModelRoutes("fake", small="m-small", large="m-large"),
        PRICES,
        sleep=_no_sleep,
        rng=lambda: 0.0,
    )
    http = httpx.AsyncClient()
    runs = build_run_manager(settings, redis=redis, store=store, http=http, router=router)

    async def factory(s: Settings) -> Container:
        return Container(
            settings=s,
            engine=StubEngine(),  # type: ignore[arg-type]
            redis=redis,
            runs=runs,
            conversations=ConversationService(store, runs, redis),
            store=store,
            http=http,
        )

    app = create_app(settings, factory)
    with respx.mock(assert_all_called=False) as mock:
        nest.mount(mock)
        async with app.router.lifespan_context(app):
            transport = ASGITransport(app=app, raise_app_exceptions=False)
            async with AsyncClient(transport=transport, base_url="http://ai") as client:
                yield ApiRig(client, store, redis, runs, provider, nest, settings)
    await http.aclose()
