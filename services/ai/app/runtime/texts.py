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
        "ar": "هوالك لسه مش بتغطي منطقتك. ممكن تختار منطقة من مناطقنا.",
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


def text(key: str, locale: Locale) -> str:
    return TEXTS[key][locale]
