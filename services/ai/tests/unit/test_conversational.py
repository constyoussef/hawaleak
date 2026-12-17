"""Messages that are not searches: identity, greeting, thanks, off-topic (agent-runtime.md 3.1).

Fixed templates, three example prompts, no tool call, no location gate, one intent call.
"""

from __future__ import annotations

import re

import pytest
import respx

from app.contracts.location import NONE
from app.contracts.parts import ClarificationPart, TextPart
from app.providers.fake import ScriptedTurn
from app.runtime.chitchat import detect_kind
from app.runtime.medicine import availability_claim
from app.runtime.texts import CHAT_SUGGESTIONS, CHAT_TEXTS
from tests.discovery_helpers import GPS, FakeNest, category, intent, make_rig, need, place

KINDS = [
    ("أنت مين؟", "about_assistant"),
    ("مين أنت اللي أنا بكلمه الآن؟", "about_assistant"),
    ("انت مين", "about_assistant"),
    ("who are you?", "about_assistant"),
    ("Are you ChatGPT?", "about_assistant"),
    ("enta meen", "about_assistant"),
    ("إزيك", "greeting"),
    ("إزيك عامل إيه", "greeting"),
    ("اهلا", "greeting"),
    ("السلام عليكم", "greeting"),
    ("hello", "greeting"),
    ("hi there", "greeting"),
    ("how are you", "greeting"),
    ("شكرا", "thanks"),
    ("شكراً يا باشا", "thanks"),
    ("thanks a lot", "thanks"),
    ("thank you", "thanks"),
    ("اكتبلي كود", "out_of_scope"),
    ("what's the weather", "out_of_scope"),
    ("الطقس عامل ايه النهارده", "out_of_scope"),
    ("tell me a joke", "out_of_scope"),
]
SEARCHES = [
    "عايز ورق وقلم",
    "فين أقرب صيدلية",
    "hi I need a pen",
    "شكرا بس فين مكتبة",
    "عايز بنادول",
    "إزيك عندك دوا للصداع",
    "do you have panadol",
    "where can I find a laptop",
]


@pytest.mark.parametrize(("text", "kind"), KINDS)
def test_keywords_find_the_kind(text: str, kind: str) -> None:
    assert detect_kind(text) == kind


@pytest.mark.parametrize("text", SEARCHES)
def test_a_real_request_is_never_chit_chat(text: str) -> None:
    assert detect_kind(text) in (None, "search")


def test_medicine_word_wins_over_chit_chat() -> None:
    assert detect_kind("شكرا، عايز دوا") == "search"
    assert detect_kind("hello, panadol?") == "search"


@pytest.mark.parametrize("locale", ["ar", "en"])
def test_templates_make_no_availability_claim_and_name_no_model(locale: str) -> None:
    for kind, by_locale in CHAT_TEXTS.items():
        text = by_locale[locale]  # type: ignore[index]
        assert not availability_claim(text, strict=False), kind
        assert not re.search(r"chatgpt|openai|gpt|claude|gemini", text, re.IGNORECASE), kind
    assert len(CHAT_SUGGESTIONS[locale]) == 3  # type: ignore[index]
    for s in CHAT_SUGGESTIONS[locale]:  # type: ignore[index]
        assert not availability_claim(s, strict=False)
        assert detect_kind(s) in (None, "search")  # a tap must start a real search


@respx.mock
@pytest.mark.parametrize(("text", "kind"), [k for k in KINDS])
async def test_non_search_answers_from_a_template_with_no_tool_call(text: str, kind: str) -> None:
    nest = FakeNest()
    nest.mount(respx.mock)
    # The model says "search" (it missed it): the keyword check still decides.
    rig = make_rig(nest, [intent(need("n1", text, "other"))])
    out, _ = await rig.run(text, NONE)  # no location: the gate is skipped too
    assert out.outcome == "conversational"
    assert nest.requests == []
    assert [c.task for c in rig.provider.calls] == ["intent"]  # one cheap call, no judge
    assert rig.phases == ["understanding"]
    [part] = out.parts
    assert isinstance(part, TextPart)
    assert part.payload.text == CHAT_TEXTS[kind]["ar"]
    assert part.payload.suggestions == CHAT_SUGGESTIONS["ar"]
    assert "؟" not in part.payload.text and "?" not in part.payload.text


@respx.mock
async def test_model_kind_is_used_when_the_keywords_are_silent_and_english_locale() -> None:
    nest = FakeNest()
    nest.mount(respx.mock)
    rig = make_rig(nest, [intent(need("n1", "x", "other"), request_kind="out_of_scope")])
    out, _ = await rig.run("recommend a movie", GPS, locale="en")
    assert out.outcome == "conversational"
    assert nest.requests == []
    assert out.text == CHAT_TEXTS["out_of_scope"]["en"]
    assert out.parts[0].payload.suggestions == CHAT_SUGGESTIONS["en"]  # type: ignore[union-attr]


@respx.mock
async def test_without_the_model_the_keywords_still_answer() -> None:
    nest = FakeNest()
    nest.mount(respx.mock)
    rig = make_rig(nest, [ScriptedTurn(task="intent", error="unavailable")] * 4)
    out, _ = await rig.run("أنت مين؟", NONE)
    assert out.outcome == "conversational"
    assert out.text == CHAT_TEXTS["about_assistant"]["ar"]
    assert nest.requests == []


@respx.mock
async def test_medicine_still_searches_even_when_the_model_says_thanks() -> None:
    nest = FakeNest(categories=[category("pharmacy", "صيدلية", ["pharmacy", "صيدلية"])])
    nest.search = {}
    nest.nearby = {("pharmacy", 1.0): [place("pharm-open-0002", "صيدلية النور", open_now=True)]}
    nest.mount(respx.mock)
    rig = make_rig(nest, [intent(need("n1", "بنادول", "medicine"), request_kind="thanks")])
    out, _ = await rig.run("شكرا، عايز بنادول", GPS)
    assert out.outcome != "conversational"
    assert nest.requests  # tools ran


@respx.mock
async def test_clarification_is_the_only_question() -> None:
    nest = FakeNest()
    nest.mount(respx.mock)
    rig = make_rig(nest, [intent(need("n1", "؟"), ambiguity="high", key="ai.clarify.whichNeed")])
    out, _ = await rig.run("عايز حاجة", GPS)
    assert out.outcome == "clarification"
    assert [p.type for p in out.parts] == ["clarification"]
    assert not [p for p in out.parts if isinstance(p, TextPart)]
    assert isinstance(out.parts[0], ClarificationPart)
    assert out.parts[0].payload.question_key == "ai.clarify.whichNeed"
