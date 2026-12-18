# Search

Status: **v1 built (Sprint 3, Dec 2026).** `GET /places/browse?q=` matches
names, type words and synonyms, cuisine/`offerings`/menu items and
districts, with Arabic normalisation and typo tolerance; the app groups
results into places and "places that offer it", with open-now and delivery
chips. Done in code rather than Postgres (see the proposal below): browse
already works in memory at pilot scale. **Not yet:** transliteration
("Sukoon" ↔ "سكون", Franco-Arabic), synonyms in data, distance-weighted
relevance, recent searches, quick intents, voice, list ⇄ map, per-category
filter sheets, compare, Ask around.

## What search covers

Request phrasing is ignored: filler words such as "عايز", "فين", "محتاج",
"قريب" or "I need a … near me" are dropped from the query before matching
(a query of only filler words is kept as typed).

One box: **"ابحث عن مكان أو حاجة… / Search a place or anything…"**. It
matches, in this order of strength:

1. **Place names** (Arabic and English).
2. **Offerings**: what a place sells or does ("بيتزا", "فني تكييف").
3. **Categories and attributes** ("جيم بحمام سباحة", "كافيه للمذاكرة").
4. **Districts** ("المعادي").

In the Pharmacies section, the box searches **medicine names** and leads
into pharmacy availability (see [`features.md`](./features.md#7-pharmacy-availability--planned-legal-review-first)).

## Ranking

Default: **relevance**, then **distance**, then **rating**, with **open now**
boosted. The user can sort by nearest, top rated, or quietest now (crowd).
Places with stale data rank lower and show their freshness.

## Arabic handling

- Normalise before matching:
  - أ/إ/آ → ا
  - ة → ه
  - ى → ي
  - strip tatweel and diacritics
- Typo tolerance (trigram similarity).
- **Transliteration:** "Sukoon" ↔ "سكون", and Franco-Arabic ("3elag").
  Store both names and match either.
- Synonyms per category, maintained in data, not code ("صيدلية" ≈
  "اجزخانة", "جيم" ≈ "نادي رياضي").

**Implementation proposal:** start in Postgres. Keep a normalised search
column (names, offerings, district) with a `pg_trgm` index. That is enough
for thousands of places. Move to a search engine (Meilisearch/Typesense)
only when the dataset or the ranking needs outgrow it.

## Layout

Search is a **full-screen destination**: tapping the search bar on home or
the map opens it. Both entry points open the same screen.

**Before typing:**

```
┌──────────────────────────────┐
│ ←  [🔍 ابحث عن مكان أو حاجة 🎤] │  search pill
├──────────────────────────────┤
│ [فاتح دلوقتي] [قريب مني]      │  quick intents
│ [هادي دلوقتي] [واي فاي للشغل] │
├──────────────────────────────┤
│ 🕘 بيتزا · فني تكييف          │  recent searches
│ ☕ 🍽 💊 🏥 ✂️ 💪               │  categories
└──────────────────────────────┘
```

**Results** are grouped by match type:

```
┌──────────────────────────────┐
│ [🔍 بيتزا                ✕]  │
│ [فاتح دلوقتي✓][الأقرب][⚙ فلاتر]  قائمة|خريطة │
├─ أماكن ──────────────────────┤
│ 🍕 بيتزا المعلم    ● فاتح    │
│    350 م · ⭐ 4.6 (84)  [📞][واتساب] │
├─ أماكن بتقدّمها ─────────────┤
│ 🍽 مطعم السرايا  "بيتزا، مشويات" │
├─ مش لاقي؟ ───────────────────┤
│ [اسأل الأماكن اللي حواليك ↗] │
└──────────────────────────────┘
```

**Rules:**

- Every result row shows the facts needed to act: **open/closed,
  distance, rating with count, live status when known**, plus
  call/WhatsApp.
- **List ⇄ map** over the same results. On the map tab, results are pins
  with a bottom sheet holding the list.
- **Filters** live in a bottom sheet and change by category:
  - cafe: Wi-Fi, work-friendly, noise
  - pharmacy: 24 h
  - clinic: specialty, online booking
  - gym: pool, ladies-only, price
  - barbershop: wait time, booking

  Applied filters show as removable chips.
- **Compare:** in a category list, selecting places shows a "Compare (n)"
  bar.
- **No results:** offer to widen the radius or drop a filter, plus **Ask
  around**. Never an empty screen.
- **Voice search** from the mic button (already in the map header).
- Follows the mobile theme and solid design system rules in `docs/ai/architecture.md`.
