"""Expansion, stop rules, ranking and confidence on canned results (no I/O, no model)."""

from __future__ import annotations

import pytest

from app.runtime.intent import IntentFrame, NeedItem
from app.runtime.search import (
    LADDER_KM,
    LocationInfo,
    SearchState,
    apply_step_ran,
    confidence,
    first_plan,
    floor_rung,
    merge_result,
    need_satisfied,
    next_plan,
    rank,
)
from app.tools.schemas import AiPlaceView
from tests.discovery_helpers import place

LOC = LocationInfo("gps", (30.0, 31.0), None, "faqous", accuracy_m=30)
AREA_LOC = LocationInfo("area", None, (30.0, 31.0), "faqous")


def need(
    nid: str = "n1",
    text: str = "قلم",
    kind: str = "product",
    hints: list[str] | None = None,
    alts: list[str] | None = None,
) -> NeedItem:
    return NeedItem(
        id=nid,
        text_original=text,
        text_normalised=text,
        kind=kind,  # type: ignore[arg-type]
        category_hints=hints or [],
        alt_phrasings=alts or [],
    )


def frame(*needs: NeedItem, urgency: str = "none") -> IntentFrame:
    return IntentFrame(needs=list(needs), urgency=urgency)  # type: ignore[arg-type]


def views(*items: dict) -> list[AiPlaceView]:  # type: ignore[type-arg]
    return [AiPlaceView.model_validate(i) for i in items]


def search_step(f: IntentFrame, loc: LocationInfo = LOC):  # type: ignore[no-untyped-def]
    return first_plan(f, loc, SearchState(), None)[0]


# ---- accuracy floor ---------------------------------------------------------------------
@pytest.mark.parametrize(
    ("acc", "idx", "approx"),
    [
        (None, 0, False),
        (30, 0, False),
        (500, 0, False),
        (800, 0, True),
        (1500, 1, True),
        (2500, 1, True),
        (3500, 2, True),
        (5000, 2, True),
        (6000, 2, True),
        (100000, 2, True),
    ],
)
def test_floor_rung(acc: float | None, idx: int, approx: bool) -> None:
    # 800 m: max(1 km, 0.8) = 1 km; over 5 km is area-level: the floor is the 7 km rung
    assert floor_rung(acc) == (idx, approx)


# ---- first plan -------------------------------------------------------------------------
def test_first_plan_searches_words_per_need_and_nearby_for_the_first_hint() -> None:
    f = frame(
        need("n1", "ورق", hints=["stationery", "bookshop"]), need("n2", "قلم", hints=["stationery"])
    )
    steps = first_plan(f, LOC, SearchState(), None)
    assert [(s.tool, s.q) for s in steps] == [
        ("places.search", "ورق"),
        ("places.search", "قلم"),
        ("places.nearby", None),
    ]
    nearby = steps[2]
    assert nearby.need_ids == ("n1", "n2") and nearby.arguments["radiusKm"] == 1.0
    assert nearby.arguments["lat"] == 30.0  # the point comes from the context, not the model


def test_first_plan_in_area_mode_sends_no_user_point_to_search() -> None:
    steps = first_plan(frame(need(hints=["stationery"])), AREA_LOC, SearchState(), None)
    assert "lat" not in steps[0].arguments and steps[0].arguments["area"] == "faqous"
    assert steps[1].arguments["lat"] == 30.0  # the centre only finds candidates


def test_medicine_plan_never_sends_the_drug_name() -> None:
    f = frame(need("n1", "بنادول", "medicine", ["pharmacy"]))
    steps = first_plan(f, LOC, SearchState(), "pharmacy")
    assert all("q" not in s.arguments for s in steps)
    assert {s.arguments["category"] for s in steps} == {"pharmacy"}


def test_place_need_with_a_category_uses_nearby_only() -> None:
    steps = first_plan(frame(need("n1", "صيدلية", "place", ["pharmacy"])), LOC, SearchState(), None)
    assert [s.tool for s in steps] == ["places.nearby"]


# ---- evidence, merge, stop rules -------------------------------------------------------------
def test_merge_dedupes_and_keeps_best_evidence_and_source_rank() -> None:
    f = frame(need("n1", "ورق", hints=["stationery"]), need("n2", "قلم", hints=["stationery"]))
    st = SearchState()
    s1, s2, s3 = first_plan(f, LOC, st, None)
    p = place("place-aaaa-0001", "A", cat="stationery", km=0.4, match="district")
    q = place("place-bbbb-0002", "B", cat="stationery", km=0.9, match="offering")
    merge_result(st, s1, views(q, p), f, keep_distance=True)
    merge_result(st, s3, views(p), f, keep_distance=True)  # category filter: right kind
    a = st.candidates["place-aaaa-0001"]
    assert a.by_need == {"n1": 2, "n2": 2} or a.by_need["n1"] == 2  # district(3) then category(2)
    assert a.source_rank == 0  # the smallest position wins
    assert st.candidates["place-bbbb-0002"].by_need["n1"] == 0
    assert len(st.candidates) == 2


def test_stop_rules_s1_and_s2() -> None:
    f = frame(need(hints=["c-cat"]))
    st = SearchState()
    step = first_plan(f, LOC, st, None)[0]
    items = [place(f"place-{i:08d}", f"P{i}", match="name", open_now=i < 3) for i in range(5)]
    merge_result(st, step, views(*items[:2], items[3]), f, keep_distance=True)
    assert not need_satisfied(st, "n1")  # two open of three
    st1 = SearchState()
    merge_result(st1, step, views(*items[:3]), f, keep_distance=True)
    assert need_satisfied(st1, "n1")  # S1: three relevant open places
    st2 = SearchState()
    merge_result(
        st2,
        step,
        views(*[place(f"place-c{i:07d}", "C", match="name", open_now=False) for i in range(5)]),
        f,
        keep_distance=True,
    )
    assert not need_satisfied(st2, "n1")  # five relevant but all closed, radius 1 km
    st2.radius_idx = 1
    assert need_satisfied(st2, "n1")  # S2: five relevant at 3 km or more


# ---- expansion policy -------------------------------------------------------------------------
def test_expansion_order_e2_then_e3_then_e4_then_e5() -> None:
    f = frame(need("n1", "قلم", hints=["a-cat", "b-cat"], alts=["pen", "قلم حبر"]))
    st = SearchState()
    for step in first_plan(f, LOC, st, None):
        apply_step_ran(st, step)  # search "قلم" and nearby a-cat at 1 km
    plan, row = next_plan(f, LOC, st, None)
    assert row == "E2" and [s.arguments["category"] for s in plan] == ["b-cat"]
    assert plan[0].arguments["radiusKm"] == 1.0
    for s in plan:
        apply_step_ran(st, s)
    plan, row = next_plan(f, LOC, st, None)
    assert row == "E3" and {s.arguments["category"] for s in plan} == {"a-cat", "b-cat"}
    assert {s.arguments["radiusKm"] for s in plan} == {3.0}
    for s in plan:
        apply_step_ran(st, s)
    assert st.widened_to == [3.0]
    # rungs 7 and 15
    for expected in (7.0, 15.0):
        plan, row = next_plan(f, LOC, st, None)
        assert row == "E3" and plan[0].arguments["radiusKm"] == expected
        for s in plan:
            apply_step_ran(st, s)
    assert st.widened_to == [3.0, 7.0, 15.0]  # never past 15 km
    plan, row = next_plan(f, LOC, st, None)
    assert row == "E4" and plan[0].q == "pen"
    apply_step_ran(st, plan[0])
    plan, row = next_plan(f, LOC, st, None)
    assert row == "E4" and plan[0].q == "قلم حبر"
    apply_step_ran(st, plan[0])
    assert next_plan(f, LOC, st, None) == ([], None)  # E5: stop


def test_phrasing_is_never_repeated_and_capped_at_three() -> None:
    f = frame(need("n1", "قلم", alts=["a1", "a2", "a3"]))
    st = SearchState()
    for step in first_plan(f, LOC, st, None):
        apply_step_ran(st, step)
    seen = []
    while True:
        plan, row = next_plan(f, LOC, st, None)
        if not plan:
            break
        assert row == "E4"
        seen.append(plan[0].q)
        apply_step_ran(st, plan[0])
    assert seen == ["a1", "a2", "a3"]


def test_no_point_means_no_nearby_expansion() -> None:
    nopoint = LocationInfo("area", None, None, "faqous")
    f = frame(need(hints=["a-cat"], alts=["pen"]))
    plan, row = next_plan(f, nopoint, SearchState(), None)
    assert row == "E4"


def test_r4_is_skipped_when_urgent_and_a_closer_closed_place_exists() -> None:
    f = frame(need(hints=["a-cat"]), urgency="open_now")
    st = SearchState()
    step = first_plan(f, LOC, st, None)[0]
    st.radius_idx = 2
    st.categories_tried["a-cat"] = 7.0
    merge_result(
        st,
        step,
        views(place("place-aaaa-0001", "A", match="name", open_now=False)),
        f,
        keep_distance=True,
    )
    plan, _ = next_plan(f, LOC, st, None)
    assert all(s.arguments.get("radiusKm") != 15.0 for s in plan)
    assert LADDER_KM[-1] == 15.0


# ---- ranking ----------------------------------------------------------------------------------
def ranked(
    f: IntentFrame,
    loc: LocationInfo,
    *results: tuple[object, list[dict]],  # type: ignore[type-arg]
    has_distances: bool = True,
    urgent: bool = False,
) -> list[str]:
    st = SearchState()
    for step, items in results:
        merge_result(st, step, views(*items), f, keep_distance=has_distances)  # type: ignore[arg-type]
    out, _ = rank(st, f, has_distances=has_distances, urgency_open_now=urgent)
    return [c.place_id for c in out]


def test_offering_beats_name_for_a_product_but_not_for_a_place() -> None:
    off = place("place-off-00001", "Off", match="offering", km=2.0)
    nam = place("place-nam-00001", "Nam", match="name", km=0.1)
    f = frame(need())
    assert ranked(f, LOC, (search_step(f), [nam, off])) == ["place-off-00001", "place-nam-00001"]
    fp = frame(need("n1", "صيدلية", "place", ["x-cat"]))
    step = search_step(frame(need("n1", "صيدلية", "product")))  # a words search for the need
    assert ranked(fp, LOC, (step, [off, nam])) == ["place-nam-00001", "place-off-00001"]


def test_open_then_unknown_then_closed() -> None:
    f = frame(need())
    items = [
        place("place-cl-000001", "C", match="name", open_now=False, km=0.1),
        place("place-un-000001", "U", match="name", open_now=None, km=0.1),
        place("place-op-000001", "O", match="name", open_now=True, km=4.0),
    ]
    assert ranked(f, LOC, (search_step(f), items)) == [
        "place-op-000001",
        "place-un-000001",
        "place-cl-000001",
    ]


def test_500m_band_then_verified_then_source_rank() -> None:
    f = frame(need())
    a = place("place-a-0000001", "A", match="name", km=0.3)  # band 0
    b = place("place-b-0000001", "B", match="name", km=0.4, status="VERIFIED")  # band 0, verified
    c = place("place-c-0000001", "C", match="name", km=0.6)  # band 1
    d = place("place-d-0000001", "D", match="name", km=None)  # no distance: after those with one
    out = ranked(f, LOC, (search_step(f), [a, c, d, b]))
    assert out == ["place-b-0000001", "place-a-0000001", "place-c-0000001", "place-d-0000001"]
    # 0.3 km vs 0.4 km: the same band, so the closer one does not win by itself
    assert out.index("place-b-0000001") < out.index("place-a-0000001")


def test_area_mode_ignores_distance_even_when_the_tool_gave_one() -> None:
    f = frame(need())
    near = place("place-near-0001", "N", match="name", km=0.1)
    far = place("place-far-00001", "F", match="name", km=9.0)
    assert ranked(f, AREA_LOC, (search_step(f, AREA_LOC), [far, near]), has_distances=False) == [
        "place-far-00001",
        "place-near-0001",
    ]  # NestJS order kept (source rank)


def test_rating_is_never_a_key_and_ties_end_on_place_id() -> None:
    f = frame(need())
    items = [
        place("place-zz-000001", "Z", match="name", km=0.1),
        place("place-aa-000001", "A", match="name", km=0.1),
    ]
    st = SearchState()
    step = search_step(f)
    merge_result(st, step, views(items[0]), f, keep_distance=True)
    merge_result(st, step, views(items[1]), f, keep_distance=True)  # both at source rank 0
    out, _ = rank(st, f, has_distances=True, urgency_open_now=False)
    assert [c.place_id for c in out] == ["place-aa-000001", "place-zz-000001"]


def test_two_needs_lift_a_place_matching_both() -> None:
    f = frame(need("n1", "ورق"), need("n2", "قلم"))
    s_paper, s_pen = first_plan(f, LOC, SearchState(), None)
    both = place("place-both-0001", "Both", match="district", km=3.0)  # weak tier, matches both
    one = place("place-one-00001", "One", match="name", km=0.1)
    st = SearchState()
    merge_result(st, s_paper, views(both, one), f, keep_distance=True)
    merge_result(st, s_pen, views(both), f, keep_distance=True)
    both_c = st.candidates["place-both-0001"]
    both_c.by_need = {"n1": 1, "n2": 1}  # both relevant
    out, _ = rank(st, f, has_distances=True, urgency_open_now=False)
    assert out[0].place_id == "place-both-0001"


def test_open_now_urgency_removes_closed_and_counts_them() -> None:
    f = frame(need(), urgency="open_now")
    items = [
        place("place-op-000001", "O", match="name", open_now=True),
        place("place-cl-000001", "C", match="name", open_now=False),
    ]
    st = SearchState()
    merge_result(st, search_step(f), views(*items), f, keep_distance=True)
    out, removed = rank(st, f, has_distances=True, urgency_open_now=True)
    assert [c.place_id for c in out] == ["place-op-000001"] and removed == 1
    # only closed places exist: they are kept rather than shown nothing
    st2 = SearchState()
    merge_result(st2, search_step(f), views(items[1]), f, keep_distance=True)
    out2, removed2 = rank(st2, f, has_distances=True, urgency_open_now=True)
    assert len(out2) == 1 and removed2 == 0


def test_class_three_is_shown_only_when_nothing_is_relevant() -> None:
    f = frame(need(hints=["a-cat"]))
    step = first_plan(f, LOC, SearchState(), None)[1]
    other = place("place-gen-00001", "General", cat="supermarket")
    st = SearchState()
    merge_result(
        st,
        step.__class__("places.nearby", {}, ("n1",), "primary_search", category="other-cat"),
        views(other),
        f,
        keep_distance=True,
    )
    out, _ = rank(st, f, has_distances=True, urgency_open_now=False)
    assert [c.place_id for c in out] == ["place-gen-00001"]
    assert confidence(out[0], {"n1": "product"}) == "low"
    rel = place("place-rel-00001", "Rel", cat="stationery")
    merge_result(st, step, views(rel), f, keep_distance=True)
    out, _ = rank(st, f, has_distances=True, urgency_open_now=False)
    assert [c.place_id for c in out] == ["place-rel-00001"]


def test_confidence_labels() -> None:
    f = frame(need(hints=["a-cat"]))
    search = search_step(f)
    near = first_plan(f, LOC, SearchState(), None)[1]
    st = SearchState()
    merge_result(
        st,
        search,
        views(
            place("place-off-00001", "O", match="offering"),
            place("place-nam-00001", "N", match="name"),
            place("place-cat-00001", "C", match="category"),
        ),
        f,
        keep_distance=True,
    )
    merge_result(st, near, views(place("place-nb-000001", "NB")), f, keep_distance=True)
    kinds = {"n1": "product"}
    got = {pid: confidence(c, kinds) for pid, c in st.candidates.items()}
    assert got == {
        "place-off-00001": "high",
        "place-nam-00001": "high",
        "place-cat-00001": "medium",
        "place-nb-000001": "medium",
    }
    # a nearby result from a category that is not the need's hint is class 3
    st2 = SearchState()
    step = near.__class__("places.nearby", {}, ("n1",), "category_search", category="zzz-cat")
    merge_result(st2, step, views(place("place-gen-00001", "G")), f, keep_distance=True)
    assert confidence(st2.candidates["place-gen-00001"], kinds) == "low"
    st2.candidates["place-gen-00001"].judged = "likely"
    st2.candidates["place-gen-00001"].by_need["n1"] = 2  # `likely` moves class 3 to 2
    assert confidence(st2.candidates["place-gen-00001"], kinds) == "medium"
    # a kind of place (a pharmacy): the right category is the best evidence there is
    assert confidence(st.candidates["place-nb-000001"], {"n1": "place"}) == "high"
