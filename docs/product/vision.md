# Vision

## The problem

Finding things **around you** in Egypt is scattered and unreliable:

- **Google Maps** knows where places are, but opening hours are often wrong
  and it can't answer "who sells X near me?".
- **Facebook groups** are where people actually ask ("anyone know where to
  buy…?"), and answers drown in thousands of unstructured posts.
- **Delivery apps** (Talabat, elmenus) cover food, and only the places that
  pay to be listed.
- **Pharmacy apps** (Vezeeta, Chefaa, Yodawy) cover medicine only.
- Small local places often have no presence anywhere except a phone number
  people pass around.

So a simple need, like "pizza that's open right now", "a gym with a pool
near me", "where does this new city sell X" or "which pharmacy has this
medicine", means hopping between apps, groups and phone calls.

## The vision

**Hawaleak (حواليك, "around you") is a local search engine for Egypt.** It
is one place to find anything near you: a venue, a product, a service or a
medicine. Every place has a structured, up-to-date profile, and you can
reach it directly.

What makes it work is **data, not features**: accurate, structured,
current information about every place (hours, contacts, what it sells or
offers, type-specific attributes, reviews, live status). **Place owners keep
it current** from their dashboard, alongside the team's data entry.

## Who it's for

| Persona | Need | Example |
| :--- | :--- | :--- |
| **Night owl** | What's open now, and how do I reach it? | Pizza at 2 a.m. in an unfamiliar area |
| **Newcomer** (moved city, student, expat) | Where is X sold / done around here? | A specific part, a tailor, a printer |
| **Comparer** | Which option fits me best? | Choosing a gym: pool, sauna, price, ladies-only |
| **Patient / carer** | Which pharmacy near me has this medicine? | A medicine in short supply |
| **Regular** | Is it busy right now? What do people say about it? | Quiet cafe to work from, barber wait time |
| **Place owner** | Be found, keep my info right, reach nearby customers | Update hours, answer "do you have X?" questions |

## Principles

1. **Answer the need, not just list places.** Search by what you want,
   not only by name.
2. **Accurate beats complete.** A wrong "open now" breaks trust faster than
   a missing place. Show freshness ("updated 2 h ago") and never fill gaps
   with invented data.
3. **Direct contact first.** Call, WhatsApp and directions are one tap
   away, because that's how people in Egypt actually reach local places.
4. **Owners are partners.** The data stays alive only if owners maintain
   it, so give them a reason to (visibility, questions from real nearby
   customers, insights).
5. **Arabic first, bilingual always.** Arabic search handles spelling
   variants and transliteration. English is first-class too.
6. **Local before broad.** Win one area completely before spreading thin.

## Guardrails (decided)

- **No delivery operations.** "Order" = call, WhatsApp, or a link to the
  place's listing on a delivery app. Hawaleak runs no couriers.
  *Replaced 2026-12-10 by [ADR-042](../decisions/ADR-042.md): customers order
  in the app and Hawaleak riders deliver (cash on delivery first).*
- **No medicine sales, no prescriptions.** Pharmacies only answer
  availability, and the user calls or visits. Online medicine sales are
  contested in Egypt (Pharmacists Syndicate), so the pharmacy feature
  needs legal review before launch. See [`market.md`](./market.md#risks).
- **Never show invented data** (no mock fallbacks, no made-up ratings or
  popularity). Demo seed data stays clearly marked and removable.
- **Verified contributions.** Crowd reports are verified as physically
  present (GPS geofence on the server, Wi-Fi SSID or QR), and points are
  awarded server-side only. See `docs/ai/security-policy.md`.

## Positioning in one line

> **Anything you need, around you — open now, one tap away.**
> **أي حاجة محتاجها، حواليك — فاتح دلوقتي وعلى بعد ضغطة.**
