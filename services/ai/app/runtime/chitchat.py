"""Requests that are not searches: identity, greetings, thanks, off-topic (agent-runtime.md 3.1).

`detect_kind` is a deliberately conservative keyword check in Egyptian and MSA Arabic, English
and Franco-Arabic. It backs up the `request_kind` of the intent call: a clear "who are you" is
never sent to a place search because the model missed it. The medicine rule always wins: a
message with a medicine word is a search (pharmacies), never chit-chat.

The answers are fixed templates (never model text), so the assistant cannot call itself a
model, a company or a brand it is not.
"""

from __future__ import annotations

from typing import Literal

from app.runtime.medicine import _tokens, _variants, is_medicine_request, normalise

RequestKind = Literal["search", "about_assistant", "greeting", "thanks", "out_of_scope"]
NON_SEARCH: frozenset[str] = frozenset({"about_assistant", "greeting", "thanks", "out_of_scope"})

MAX_TOKENS = 12  # a longer message is a real request, not chit-chat

_ABOUT_PHRASES = tuple(
    f" {normalise(p)} "
    for p in (
        # Arabic (Egyptian and MSA)
        "انت مين",
        "انتا مين",
        "انتي مين",
        "مين انت",
        "مين انتا",
        "من انت",
        "من تكون",
        "انت ايه",
        "ايه انت",
        "انت اي",
        "انت بتعمل ايه",
        "بتعمل ايه",
        "تقدر تعمل ايه",
        "بتساعد في ايه",
        "بتقدر تعمل ايه",
        "عرفني بنفسك",
        "عرف بنفسك",
        "اسمك ايه",
        "ايه اسمك",
        "ما اسمك",
        "ما هو اسمك",
        "انت بوت",
        "انت روبوت",
        "انت انسان",
        "انت ذكاء اصطناعي",
        # English
        "who are you",
        "who r u",
        "who is this",
        "what are you",
        "what is this",
        "what can you do",
        "what do you do",
        "your name",
        "tell me about yourself",
        "introduce yourself",
        "who am i talking to",
        "who am i speaking to",
        "are you a bot",
        "are you a robot",
        "are you human",
        "are you ai",
        # Franco-Arabic
        "enta meen",
        "inta meen",
        "enta mean",
        "inta mean",
        "ant meen",
        "meen enta",
        "meen inta",
        "enta eh",
        "inta eh",
        "ismak eh",
    )
)
_ABOUT_TOKENS = frozenset({"chatgpt", "openai", "gpt", "gemini", "claude"})

_GREETING_STRONG = frozenset(
    normalise(w)
    for w in (
        "ازيك ازيكم ازيكو ازيكوا ازيك اخبارك اخباركم كيفك كيف حالك اهلا اهلين اهلاً مرحبا مرحبتين "
        "هلا هلو هاي سلام السلام صباح مساء ازاي عامل عاملين "
        "hi hello hey hola yo howdy greetings salam ahlan marhaba sabah ezayak ezzayak ezayek "
        "ezayyak ezay 3amel 3amlin"
    ).split()
)
_GREETING_WEAK = frozenset(
    normalise(w)
    for w in (
        "ايه اي يا باشا بيك بك الخير النور الفل عليكم ورحمه الله وبركاته وسهلا و معاك صديقي "
        "there good morning evening afternoon how are you doing el kheir eih eh ya basha"
    ).split()
)
_GREETING_PHRASES = frozenset(
    normalise(p)
    for p in ("how are you", "how r u", "what s up", "whats up", "how is it going", "sup")
)

_THANKS_STRONG = frozenset(
    normalise(w)
    for w in (
        "شكرا شكراً شكرن تسلم تسلمي تسلموا متشكر متشكره ميرسي مرسي مشكور thanks thank thx thanx "
        "ty tysm shukran shokran merci"
    ).split()
)
_THANKS_WEAK = frozenset(
    normalise(w)
    for w in (
        "ليك لك ليكم يا جدا كتير الف ألف جزيلا جزيل ايدك ايديك باشا بيك ربنا يخليك you so much a "
        "lot very ya basha"
    ).split()
)

_OUT_WORDS = frozenset(
    normalise(w)
    for w in (
        "كود اكواد برمجه برمج بايثون python javascript sql code coding program programming "
        "script طقس weather forecast نكته نكت joke jokes قصيده شعر poem ترجم ترجمه translate "
        "translation essay homework واجب اخبار news"
    ).split()
)


def _forms(tokens: list[str]) -> list[set[str]]:
    return [_variants(t) | {t} for t in tokens]


def _only(tokens: list[str], strong: frozenset[str], weak: frozenset[str]) -> bool:
    """Every token is a strong or weak word and at least one is strong."""
    hit = False
    for forms in _forms(tokens):
        if forms & strong:
            hit = True
        elif not forms & weak:
            return False
    return hit


def detect_kind(text: str) -> RequestKind | None:
    """The kind a clear keyword says, or None when the message is not clearly chit-chat."""
    if is_medicine_request(text):
        return "search"
    tokens = _tokens(text)
    if not tokens or len(tokens) > MAX_TOKENS:
        return None
    joined = f" {' '.join(tokens)} "
    if any(p in joined for p in _ABOUT_PHRASES) or any(t in _ABOUT_TOKENS for t in tokens):
        return "about_assistant"
    if _only(tokens, _THANKS_STRONG, _THANKS_WEAK):
        return "thanks"
    if _only(tokens, _GREETING_STRONG, _GREETING_WEAK) or " ".join(tokens) in _GREETING_PHRASES:
        return "greeting"
    if any(forms & _OUT_WORDS for forms in _forms(tokens)):
        return "out_of_scope"
    return None
