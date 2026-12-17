"""Untrusted text and the model-facing view of tool results (tool-contracts.md 8.2).

Place names, offerings, districts, landmarks and category names are written by other people.
Before anything reaches the model, every such string is normalised, stripped of control and
bidirectional characters, flattened, defanged (`<` `>`) and cut. The model gets a compact view:
ids, flags and the sanitised text under an `untrusted` key, wrapped in a `<tool_result>` block
the system prompt describes as data. Phone numbers, coordinates and addresses never go to the
model: cards are built by code from the full result, by id.
"""

from __future__ import annotations

import json
import logging
import re
import unicodedata
from typing import Any

log = logging.getLogger(__name__)

MAX_PLACES_TO_MODEL = 10
MAX_LEN = {"name": 80, "nameAr": 80, "district": 80, "landmark": 80, "offerings": 160}
MAX_CATEGORY_TEXT = 60

# Bidirectional controls are Cf, so the category filter below removes them; they are listed in
# the tests too, as a regression guard.
_WS = re.compile(r"\s+")
_ID_SAFE = re.compile(r"[^A-Za-z0-9_-]")

# Cheap detector: it counts, it never blocks (security-and-permissions.md 6.4).
_INJECTION = re.compile(
    r"ignore (all |the )?(previous|prior|above)|system prompt|you are now|<\s*/?\s*tool_result|"
    r"tool_call|disregard|تجاهل|انس[ىي] (كل )?التعليمات|التعليمات السابقة",
    re.IGNORECASE,
)


def sanitise_text(value: str | None, max_len: int) -> str | None:
    """The five steps of tool-contracts.md 8.2. Returns None when nothing is left."""
    if not value:
        return None
    text = unicodedata.normalize("NFKC", value)
    text = _WS.sub(" ", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) not in ("Cc", "Cf", "Cs", "Co"))
    text = text.replace("<", "‹").replace(">", "›")
    text = _WS.sub(" ", text).strip()[:max_len].strip()
    return text or None


def injection_hits(*texts: str | None) -> int:
    return sum(1 for t in texts if t and _INJECTION.search(t))


def place_model_view(place: dict[str, Any]) -> dict[str, Any]:
    """The compact, safe view of one `AiPlaceView` (as a dict)."""
    untrusted: dict[str, str] = {}
    for key, limit in MAX_LEN.items():
        clean = sanitise_text(place.get(key), limit)
        if clean:
            untrusted[key] = clean
    view: dict[str, Any] = {
        "id": place["id"],
        "categorySlug": place["category"]["slug"],
        "availability": "unknown",
    }
    status = place.get("openStatus")
    if status:
        view["openNow"] = status["openNow"]
        for key in ("closesAt", "opensAt"):
            if status.get(key):
                view[key] = status[key]
    view["isOpen24Hours"] = bool(place.get("isOpen24Hours"))
    view["hasDelivery"] = bool(place.get("hasDelivery"))
    for key in ("distanceKm", "match", "locationStatus"):
        if place.get(key) is not None:
            view[key] = place[key]
    if untrusted:
        view["untrusted"] = untrusted
    return view


def project_tool_data(tool: str, data: dict[str, Any]) -> dict[str, Any]:
    """What the model may see of a successful tool result. Unknown tools pass unchanged."""
    if tool in ("places.search", "places.nearby", "places.details"):
        items = data.get("items") or []
        out: dict[str, Any] = {"items": [place_model_view(p) for p in items[:MAX_PLACES_TO_MODEL]]}
        for key in ("total", "usedLocation", "hasMore"):
            if key in data:
                out[key] = data[key]
        if len(items) > MAX_PLACES_TO_MODEL:
            out["truncated"] = True
        if tool == "places.details":
            out["notFoundCount"] = len(data.get("notFoundIds") or [])
        return out
    if tool == "categories.list":
        return {
            "items": [
                {
                    "slug": c["slug"],
                    "untrusted": {
                        "nameAr": sanitise_text(c.get("nameAr"), MAX_CATEGORY_TEXT),
                        "nameEn": sanitise_text(c.get("nameEn"), MAX_CATEGORY_TEXT),
                        "keywords": [
                            k
                            for k in (
                                sanitise_text(w, MAX_CATEGORY_TEXT)
                                for w in c.get("keywords", [])[:8]
                            )
                            if k
                        ],
                    },
                }
                for c in data.get("items", [])
            ]
        }
    if tool == "areas.resolve":
        resolved = data.get("resolved")
        if resolved:
            area = resolved.get("area")
            return {
                "resolved": {
                    "areaSlug": area["slug"] if area else None,
                    "inside": resolved["inside"],
                    "distanceKm": resolved.get("distanceKm"),
                }
            }
        return {"areas": [{"slug": a["slug"], "radiusKm": a["radiusKm"]} for a in data["areas"]]}
    return data


def wrap_tool_result(tool: str, call_id: str, data: dict[str, Any]) -> str:
    """The text the model reads for a successful call: projected, then delimited."""
    body = json.dumps(project_tool_data(tool, data), ensure_ascii=False, separators=(",", ":"))
    cid = _ID_SAFE.sub("", call_id)[:40]
    return f'<tool_result tool="{tool}" call="{cid}">\n{body}\n</tool_result>'
