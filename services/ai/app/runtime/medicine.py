"""The medicine rule's text checks (ADR-074 answer 4, agent-runtime.md 4.6, location-and-search
10.4).

Two pure functions, no model and no I/O:

- `is_medicine_request(text)`: a deliberately conservative keyword check in Arabic (dialect
  included), English and Franco-Arabic. It backs up the intent call: a model miss on a clear
  word still triggers the rule. A false positive only means "show pharmacies and say call
  first", which is safe.
- `availability_claim(text, strict)`: does text claim that something is available, in stock,
  sold or held? `strict` (medicine) blocks every availability word, even negated, because the
  agent never states whether a medicine is available in either direction. The relaxed form (any
  other need, where every card is `unknown`) blocks affirmative claims and lets "not confirmed,
  call first" through.
"""

from __future__ import annotations

import re
import unicodedata

_TASHKEEL = re.compile("[ً-ٰٟـ]")
_NON_WORD = re.compile(r"[^\w]+", re.UNICODE)
_AR_PREFIXES = ("وبال", "وال", "بال", "لل", "ال", "وب", "ول", "و", "ب", "ل", "ك", "ف")
_AR_SUFFIXES = ("هم", "ها", "هن", "نا", "كم", "ك", "ه", "ي", "ات", "ين", "ون")


def normalise(text: str) -> str:
    """Lower-case, NFKC, strip diacritics, unify Arabic letter forms. Keeps spaces."""
    t = unicodedata.normalize("NFKC", text).lower()
    t = _TASHKEEL.sub("", t)
    for src, dst in (
        ("أ", "ا"),
        ("إ", "ا"),
        ("آ", "ا"),
        ("ى", "ي"),
        ("ة", "ه"),
        ("ؤ", "و"),
        ("ئ", "ي"),
        ("ء", ""),
    ):
        t = t.replace(src, dst)
    return t


def _tokens(text: str) -> list[str]:
    return [tok for tok in _NON_WORD.split(normalise(text)) if tok]


def _variants(token: str) -> set[str]:
    """The token, with one Arabic prefix and/or one suffix removed (the clitics)."""
    forms = {token}
    for pre in _AR_PREFIXES:
        if token.startswith(pre) and len(token) - len(pre) >= 2:
            forms.add(token[len(pre) :])
    for form in list(forms):
        for suf in _AR_SUFFIXES:
            if form.endswith(suf) and len(form) - len(suf) >= 2:
                forms.add(form[: -len(suf)])
    return forms


def _norm_set(words: str) -> frozenset[str]:
    return frozenset(normalise(w) for w in words.split())


# ---- medicine detection ----------------------------------------------------------------
_MEDICINE_WORDS = _norm_set(
    # Arabic and Egyptian dialect: medicine, treatment, prescription, forms, common drugs
    "دوا دواء ادويه دويه ادوية علاج علاجات روشته روشتة ريسيت اقراص قرص كبسوله كبسولات حقنه حقن "
    "انسولين مسكن مسكنات بنادول بانادول باراسيتامول كونجستال فولتارين بروفين اسبرين انتيبيوتيك "
    "فيتامين فيتامينات اوجمنتين اوغمنتين ديكسا"
    # English
    " medicine medicines medication medications drug drugs pill pills tablet tablets capsule "
    "capsules prescription antibiotic antibiotics insulin painkiller painkillers paracetamol "
    "panadol ibuprofen aspirin vitamin vitamins ointment"
    # Franco-Arabic
    " dawa dawaa adwia adwiya"
)
_MEDICINE_PHRASES = tuple(
    normalise(p) for p in ("مضاد حيوي", "مضادات حيويه", "وصفه طبيه", "حبوب منع", "نقط للعين")
)


def is_medicine_request(text: str) -> bool:
    norm = normalise(text)
    if any(p in norm for p in _MEDICINE_PHRASES):
        return True
    if "وصفه" in norm and "طبيه" in norm:  # "الوصفة الطبية" with the article
        return True
    return any(_variants(tok) & _MEDICINE_WORDS for tok in _tokens(text))


# ---- availability claims ----------------------------------------------------------------
_AR_CLAIM_WORDS = _norm_set(
    "موجود موجوده موجودين موجودات متوفر متوفره متوفرين متاح متاحه متاحين متواجد متواجده "
    "عندهم عندها عنده عندنا ستوك مخزون خلصان هتلاقي هتلاقيه تلاقي تلاقيه بيبيعو بيبيع يبيع "
    "بيبيعوه بتبيع بيوفرو بيوفر يوفر"
)
# Strict (medicine): any of these, even negated or inside a longer sentence.
_EN_STRICT = re.compile(
    r"\b(available|availability|unavailable|in stock|out of stock|stock|stocked|stocks|"
    r"has|have|having|carry|carries|carrying|sell|sells|selling|sold|supply|supplies|supplied|"
    r"on hand|got it|offer|offers)\b",
    re.IGNORECASE,
)
# Relaxed (other needs, all cards unknown): affirmative claims only.
_EN_RELAXED = re.compile(
    r"\b(is|are|be|currently)? ?(available|in stock)\b|"
    r"\b(has|have|carries|carry|sells|sell|stocks|stock) (it|them|both|this|that|the|a|some|any)\b|"
    r"\bthey (have|sell|carry|stock)\b|\bgot it\b",
    re.IGNORECASE,
)
_UNKNOWN_MARKER = re.compile(
    r"unknown|not confirmed|unconfirmed|can't tell|cannot tell|can not tell|don't know|not sure|"
    r"مش مؤكد|مش متاكد|مش متأكد|مؤكدش|مش عارف|مش قادر",
    re.IGNORECASE,
)
_CLAUSE = re.compile(r"[.!?؟,،;:\n]+")


def _ar_claim(text: str) -> bool:
    return any(_variants(tok) & _AR_CLAIM_WORDS for tok in _tokens(text))


def availability_claim(text: str, *, strict: bool) -> bool:
    """True when `text` claims (or, strict, merely talks about) availability or stock."""
    if strict:
        return bool(_EN_STRICT.search(text)) or _ar_claim(text)
    for clause in _CLAUSE.split(text):
        if not clause.strip() or _UNKNOWN_MARKER.search(clause):
            continue
        if _EN_RELAXED.search(clause) or _ar_claim(clause):
            return True
    return False
