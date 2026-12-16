"""Tool input and output models (tool-contracts.md 4 to 8) and the registered tool specs."""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from pydantic import ValidationError

from app.tools.client import NestToolClient
from app.tools.discovery import DISCOVERY_TOOL_NAMES, register_discovery_tools
from app.tools.registry import ToolRegistry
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
from tests.discovery_helpers import area, category, place


def bad(model: type, **kw: Any) -> None:
    with pytest.raises(ValidationError):
        model(**kw)


def test_places_search_input_limits() -> None:
    ok = PlacesSearchIn(q="ورق", area="faqous", lat=30.0, lng=31.0, openNow=True)
    assert ok.page == 1 and ok.pageSize == 10  # the tool default is 10, not the DTO's 20
    PlacesSearchIn(q="x" * 60)
    bad(PlacesSearchIn, q="x" * 61)
    bad(PlacesSearchIn, lat=30.0)  # lat and lng travel together
    bad(PlacesSearchIn, lng=31.0)
    bad(PlacesSearchIn, lat=91, lng=0)
    bad(PlacesSearchIn, lat=0, lng=181)
    bad(PlacesSearchIn, pageSize=51)
    bad(PlacesSearchIn, pageSize=0)
    bad(PlacesSearchIn, page=0)
    bad(PlacesSearchIn, category="Pharmacy")  # slug pattern
    bad(PlacesSearchIn, area="x")
    bad(PlacesSearchIn, type="PHARMACY")  # the legacy field is not exposed
    bad(PlacesSearchIn, q="a", unknown=1)


def test_places_nearby_input_limits() -> None:
    ok = PlacesNearbyIn(lat=30, lng=31)
    assert ok.radiusKm == 5 and ok.limit == 10
    PlacesNearbyIn(lat=30, lng=31, radiusKm=0.1)
    PlacesNearbyIn(lat=30, lng=31, radiusKm=50, limit=50)
    bad(PlacesNearbyIn, lat=30, lng=31, radiusKm=0.09)
    bad(PlacesNearbyIn, lat=30, lng=31, radiusKm=50.1)
    bad(PlacesNearbyIn, lat=30, lng=31, limit=51)
    bad(PlacesNearbyIn, lng=31)  # lat required
    bad(PlacesNearbyIn, lat=30, lng=31, q="pen")  # nearby has no text query


def test_place_details_input_limits() -> None:
    PlaceDetailsIn(ids=["ckplace000001"])
    PlaceDetailsIn(ids=[f"ckplace{i:06d}" for i in range(10)])
    bad(PlaceDetailsIn, ids=[])
    bad(PlaceDetailsIn, ids=[f"ckplace{i:06d}" for i in range(11)])
    bad(PlaceDetailsIn, ids=["short"])
    bad(PlaceDetailsIn, ids=["has space in id"])


def test_categories_and_areas_inputs() -> None:
    CategoriesListIn()
    bad(CategoriesListIn, x=1)
    AreasResolveIn()
    AreasResolveIn(lat=30, lng=31)
    bad(AreasResolveIn, lat=30)
    bad(AreasResolveIn, lat=30, lng=200)


def test_place_output_accepts_the_projection_and_defaults_optional_fields() -> None:
    p = place("place-aaaa-0001", "A", open_now=True)
    out = PlacesSearchOut.model_validate(
        {
            "items": [p],
            "total": 1,
            "page": 1,
            "pageSize": 10,
            "hasMore": False,
            "usedLocation": True,
        }
    )
    item = out.items[0]
    assert item.distanceKm is None and item.match is None  # absent on the wire
    assert item.openStatus is not None and item.openStatus.closesAt is None
    assert item.availability == "unknown"
    assert PlacesNearbyOut.model_validate({"items": [p]}).items[0].id == "place-aaaa-0001"


@pytest.mark.parametrize(
    "mutation",
    [
        {"rating": 4.5},  # dropped on purpose by the projection
        {"notes": "staff only"},
        {"instagram": "x"},
        {"availability": "verified"},  # a constant in v1
        {"locationStatus": "MAYBE"},
        {"match": "rating"},
    ],
)
def test_place_output_is_strict(mutation: dict[str, Any]) -> None:
    p = {**place("place-aaaa-0001", "A"), **mutation}
    with pytest.raises(ValidationError):
        PlacesNearbyOut.model_validate({"items": [p]})


def test_place_output_requires_the_contract_fields() -> None:
    p = place("place-aaaa-0001", "A")
    del p["phone"]
    with pytest.raises(ValidationError):
        PlacesNearbyOut.model_validate({"items": [p]})


def test_details_categories_areas_outputs() -> None:
    detail = {
        **place("place-aaaa-0001", "A"),
        "weeklyHours": [{"weekday": 0, "opensMin": 540, "closesMin": 1260}],
        "building": None,
        "floor": {"level": 1, "label": None, "labelAr": None},
        "unit": None,
        "entranceDescription": None,
        "entranceDescriptionAr": None,
        "acceptsCards": False,
    }
    d = PlaceDetailsOut.model_validate({"items": [detail], "notFoundIds": ["gone-id-0001"]})
    assert d.notFoundIds == ["gone-id-0001"]
    c = CategoriesListOut.model_validate({"items": [category("cafe", "كافيه")]})
    assert c.items[0].slug == "cafe"
    listed = {**area(), "categories": [{"slug": "cafe", "count": 3}]}
    r = AreasResolveOut.model_validate({"resolved": None, "areas": [listed]})
    assert r.areas is not None and r.areas[0].categories[0].count == 3
    res = AreasResolveOut.model_validate(
        {"resolved": {"area": area(), "inside": True, "distanceKm": 0}, "areas": None}
    )
    assert res.resolved is not None and res.resolved.inside
    with pytest.raises(ValidationError):
        AreasResolveOut.model_validate({"resolved": None, "areas": None, "extra": 1})


def test_registry_has_the_five_tools_with_the_spec_limits() -> None:
    reg = ToolRegistry()
    register_discovery_tools(reg, NestToolClient(httpx.AsyncClient(), "http://api:4700"))
    assert reg.names() == set(DISCOVERY_TOOL_NAMES)
    expected = {
        "places.search": ("/internal/ai-tools/places-search", 5.0, 6),
        "places.nearby": ("/internal/ai-tools/places-nearby", 3.0, 6),
        "places.details": ("/internal/ai-tools/place-details", 3.0, 3),
        "categories.list": ("/internal/ai-tools/categories-list", 3.0, 1),
        "areas.resolve": ("/internal/ai-tools/areas-resolve", 3.0, 2),
    }
    for name, (endpoint, timeout, calls) in expected.items():
        spec = reg.get(name)
        assert spec is not None
        assert (spec.endpoint, spec.timeout_s, spec.per_run_max_calls) == (endpoint, timeout, calls)
        assert spec.max_retries == 2 and spec.idempotent
        assert spec.retry_on == {"timeout", "unavailable"}  # 4xx and 429 are never retried
        assert spec.input_model.model_config["extra"] == "forbid"
    # the token's `tools` claim narrows what the model sees; output schemas are never shown
    shown = reg.model_schemas({"places.search"})
    assert [s.name for s in shown] == ["places.search"]
    assert "total" not in str(shown[0].input_json_schema)
