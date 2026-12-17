"""The five read-only discovery tools, registered over the NestJS client (tool-contracts.md 4-7)."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from app.core.run_context import RunContext
from app.tools.client import NestToolClient
from app.tools.registry import ToolHandler, ToolKind, ToolRegistry, ToolSpec
from app.tools.schemas import (
    AreasResolveIn,
    AreasResolveOut,
    CategoriesListIn,
    CategoriesListOut,
    PlaceDetailsIn,
    PlaceDetailsOut,
    PlacesNearbyIn,
    PlacesNearbyOut,
    PlacesSearchIn,
    PlacesSearchOut,
)

DISCOVERY_TOOL_NAMES = frozenset(
    {"places.search", "places.nearby", "places.details", "categories.list", "areas.resolve"}
)
PHASE3_RETRY_ON = frozenset({"timeout", "unavailable"})  # 429 is the per-run ceiling: no retry


def _handler(client: NestToolClient, endpoint: str, timeout_s: float) -> ToolHandler:
    async def handle(args: BaseModel, ctx: RunContext) -> dict[str, Any]:
        return await client.call(endpoint, args, ctx, timeout_s=timeout_s)

    return handle


def register_discovery_tools(registry: ToolRegistry, client: NestToolClient) -> None:
    def add(
        name: str,
        endpoint: str,
        description: str,
        hints_ar: str,
        inp: type[BaseModel],
        out: type[BaseModel],
        *,
        timeout_s: float,
        max_calls: int,
    ) -> None:
        registry.register(
            ToolSpec(
                name=name,
                description=description,
                input_model=inp,
                output_model=out,
                kind=ToolKind.READ_ONLY,
                endpoint=f"/internal/ai-tools/{endpoint}",
                handler=_handler(client, endpoint, timeout_s),
                hints_ar=hints_ar,
                timeout_s=timeout_s,
                max_retries=2,
                retry_on=PHASE3_RETRY_ON,  # type: ignore[arg-type]
                per_run_max_calls=max_calls,
            )
        )

    add(
        "places.search",
        "places-search",
        "Search places by words, category, area and open status. Matches place names, category "
        "words, what the place offers and district. Returns places, not products. Use "
        "places.nearby when there are no words.",
        "دوّر على / عايز / فين ألاقي / ورق / قلم / صيدلية / كشري",
        PlacesSearchIn,
        PlacesSearchOut,
        timeout_s=5.0,
        max_calls=6,
    )
    add(
        "places.nearby",
        "places-nearby",
        "List places within a radius of the user's point, nearest first, optionally of one "
        "category. Use it for 'near me' with no search words, and to widen the radius.",
        "قريب مني / حواليا / في المنطقة",
        PlacesNearbyIn,
        PlacesNearbyOut,
        timeout_s=3.0,
        max_calls=6,
    )
    add(
        "places.details",
        "place-details",
        "Get fuller details for places you already found: weekly hours, address, floor and "
        "entrance hints, contact. Pass the place ids from earlier results.",
        "تفاصيل / مواعيد الشغل / العنوان / رقم التليفون",
        PlaceDetailsIn,
        PlaceDetailsOut,
        timeout_s=3.0,
        max_calls=3,
    )
    add(
        "categories.list",
        "categories-list",
        "List the place categories (slug, Arabic and English names, search synonyms). Use the "
        "slug in places.search and places.nearby.",
        "",
        CategoriesListIn,
        CategoriesListOut,
        timeout_s=3.0,
        max_calls=1,
    )
    add(
        "areas.resolve",
        "areas-resolve",
        "Find which Hawaleak area a point is in, or list the areas Hawaleak covers. Use it "
        "before places.search to pick the area slug.",
        "",
        AreasResolveIn,
        AreasResolveOut,
        timeout_s=3.0,
        max_calls=2,
    )
