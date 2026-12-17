"""Short fixed texts the runtime may show without a model call (templates).

The app shows `notice` and `clarification` parts by i18n key; these strings only back the
`text` part that must travel with them (streaming-protocol.md 5.1 rule 7). None of them states
availability: the medicine template names no medicine and no stock, and a test runs every
template through the availability check.
"""

from __future__ import annotations

from typing import Literal

Locale = Literal["ar", "en"]

TEXTS: dict[str, dict[Locale, str]] = {
    "found": {
        "en": "Here are places that may fit. Availability is not confirmed, so call before you go.",
        "ar": "دي أماكن ممكن تفيدك. مش مؤكد إن اللي بتدوّر عليه متوفر، كلّمهم قبل ما تروح.",
    },
    "medicine": {
        "en": "Here are pharmacies near you, open ones first. Please call before you go.",
        "ar": "دي صيدليات قريبة منك، المفتوحة الأول. كلّمهم قبل ما تروح.",
    },
    "nothing": {
        "en": "I could not find a matching place nearby. You can pick another area or try "
        "other words.",
        "ar": "ملقيتش مكان مناسب قريب. ممكن تختار منطقة تانية أو تجرّب كلمات تانية.",
    },
    "outside": {
        "en": "Hawaleak does not cover your area yet. You can pick one of our areas instead.",
        "ar": "حواليك لسه مش بتغطي منطقتك. ممكن تختار منطقة من مناطقنا.",
    },
    "no_pharmacy": {
        "en": "I could not find a pharmacy category to search. Please try again later.",
        "ar": "ملقيتش تصنيف صيدليات أدوّر فيه. جرّب تاني بعد شوية.",
    },
    "ai.clarify.whereAreYou": {
        "en": "Where are you? Share your location or pick an area and I will look nearby.",
        "ar": "إنت فين؟ شارك موقعك أو اختار منطقة وأنا أدوّر حواليك.",
    },
    "ai.clarify.whichNeed": {
        "en": "What are you looking for?",
        "ar": "بتدوّر على إيه؟",
    },
    "ai.clarify.confirmArea": {
        "en": "Your location is not precise. Which area are you in?",
        "ar": "موقعك مش دقيق. إنت في أنهي منطقة؟",
    },
}


# Answers to messages that are not searches (agent-runtime.md 3.1). Fixed text, never model
# text: the assistant never names a model or a company, and never states availability.
CHAT_TEXTS: dict[str, dict[Locale, str]] = {
    "about_assistant": {
        "en": "I'm the Hawaleak assistant. I help you find places and services near you, like a "
        "pharmacy, a bookshop or a shop. Availability is not confirmed, so call the place "
        "before you go.",
        "ar": "أنا مساعد حواليك. بساعدك توصل لأماكن وخدمات قريبة منك، زي صيدلية أو مكتبة أو محل. "
        "التوفر مش مؤكد، فكلّم المكان قبل ما تروح.",
    },
    "greeting": {
        "en": "Hi there! Tell me what you need and I will look for it near you.",
        "ar": "أهلًا بيك! قولّي محتاج إيه وأنا أدوّر لك عليه حواليك.",
    },
    "thanks": {
        "en": "You're welcome! Tell me if you need anything else.",
        "ar": "العفو! لو محتاج أي حاجة تانية قولّي.",
    },
    "out_of_scope": {
        "en": "I can only help you find places and services near you. Try one of these.",
        "ar": "أنا بساعدك بس توصل لأماكن وخدمات قريبة منك. جرّب واحدة من دول.",
    },
}

# Three example prompts shown as chips under a conversational answer.
CHAT_SUGGESTIONS: dict[Locale, list[str]] = {
    "en": [
        "I need paper and a pen",
        "An open pharmacy near me",
        "The closest bookshop",
    ],
    "ar": [
        "عايز ورق وقلم",
        "صيدلية فاتحة قريبة مني",
        "أقرب مكتبة ليا",
    ],
}


def chat_text(kind: str, locale: Locale) -> str:
    return CHAT_TEXTS[kind][locale]


def text(key: str, locale: Locale) -> str:
    return TEXTS[key][locale]
