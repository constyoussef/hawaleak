# 01 — Visual exploration (redesign, Phase 1)

Status: **Approved** (2026-12-11): direction A, named **Mada**. Decisions in §6 and [ADR-048](../decisions/ADR-048.md).
Builds on [`00-product-audit.md`](./00-product-audit.md).

Approved inputs: transformation **radical**, theme **adaptive**
(light/dark/system, each designed on its own), identity **evolve**, UI
**editorial**, density **balanced**, brand colour **new** (not the red/coral).

Fixed by the audit: the agreed UX contract (calm hub, one pattern, ≤ 3 taps,
users of all ages), never-invented-data, status semantics, real-photo
scarcity, Arabic-first.

---

## 0. The reconciling idea: editorial in form, not in volume

"Editorial" usually means stories, curated collections and big photography.
Hawaleak has none of that content, and its agreed home has room for only one
contextual card. So the editorial quality has to come from things the
product **does** have:

| Editorial tool | What carries it in Hawaleak |
| :--- | :--- |
| A strong headline | "محتاج إيه؟" set as a real display line, not a 30 pt title |
| A masthead | The area and the time of day: "فاقوس · بالليل" is the issue and the date |
| Pull quotes / big figures | The answers: **"يقفل ١٢ ص"**, **"٣٥٠ م"**, **"الكشف ٢٠٠ج"**, set as display numerals |
| Sections with rhythm | Home alternates *index* (categories), *feature* (the one contextual card), *list* (open now), with different compositions, not three card blocks |
| Photography with a rule | Real storefront photos in one consistent crop and treatment, and a designed typographic cover when there's no photo |
| Margins and rules | Hairline rules and generous outer margins instead of a card around everything |

This keeps every agreed UX decision and changes how the product looks and
feels. No collection, story or rating is invented.

---

## 1. Three directions

### A. Editorial Indigo: "المدى / The Radius"

- **Idea:** حواليك is a circle drawn around you. The motif is **the
  arc**: a partial ring that frames the hero, marks distance on cards,
  becomes the selected-pin ring on the map, the pull-to-refresh sweep and
  the loading indicator. "You" are always a warm peach dot at its centre.
- **Palette:** Paper `#F5F2EB` / Midnight Ink `#171725`, Electric Indigo
  for brand, Peach for "you" and warmth, Sage and Stone as quiet
  supporting tones.
- **Type:** Alexandria for display and headings (geometric, confident,
  very legible Arabic), a calmer text face for body, big tabular numerals.
- **Composition:** generous start-aligned margins, a large display question,
  asymmetric category index (one large type tile + smaller ones), hairline
  rules between sections, few boxes.
- **Feels like:** a city magazine's guide pages, printed on warm paper.
  Light theme is paper and ink; dark theme is ink and lamplight (indigo glows
  lighter, peach stays warm). They're not inversions of each other.

### B. Contemporary Urban: "إشارة / Signal"

- **Idea:** street signage and transit maps. Dense black type, hard edges,
  a grid of rules, distances and times as big signal numerals; category
  colours as transit-line colours.
- **Palette:** near-black and white, indigo as the "line" colour,
  safety-orange as accent, almost no warmth.
- **Type:** a condensed grotesk feel (in Arabic: tight, bold Kufi-leaning
  display), monospaced-looking numerals.
- **Composition:** strict modular grid, square corners, strong dividers,
  dark-first.
- **Strengths:** very distinctive; numerals-as-answers is excellent.
- **Weaknesses:** cold for a family-and-pharmacy town app; dark-first is
  wrong for daytime outdoor use; hard edges and density work against
  ux-flow's "calm hub" and older users; orange collides with
  closing-soon amber.

### C. Minimal Organic Discovery: "بلدنا / Garden"

- **Idea:** soft, local, human. Rounded organic shapes, sage and clay,
  hand-drawn-feeling category marks, lots of air.
- **Palette:** paper, sage as primary, clay/peach accent, indigo only as
  a small detail.
- **Type:** rounded humanist Arabic, soft weights.
- **Composition:** blobs and pebble shapes, centred layouts, large padding.
- **Strengths:** warm, friendly, very calm.
- **Weaknesses:** weak recognisability (sage brands are everywhere in 2026
  wellness apps); sage fails AA as text (1.95:1 on paper) so the "brand
  colour" can't carry text or actions; sage is easily confused with the
  "open" green, which is a status colour; low information density; soft
  shapes read as "lifestyle", not "useful now".

### Comparison against the approved direction

| Criterion | A. Radius | B. Signal | C. Garden |
| :--- | :--- | :--- | :--- |
| Editorial | **Strong**: type, margins, rules, display numerals | Strong, but more "infographic" | Weak, more "lifestyle" |
| Balanced density | **Yes** | Too dense | Too sparse |
| New, recognisable brand | **Indigo + peach dot + arc**: ownable | Indigo/black/orange: generic urban | Sage: crowded space |
| Light and dark each designed | **Paper/ink and ink/lamplight** | Dark-first; light is an afterthought | Light-first; dark is muddy |
| Fits ux-flow (calm, all ages, ≤ 3 taps) | **Yes** | Partly | Yes |
| Status colours stay unambiguous | **Yes** (indigo ≠ green/amber/grey) | Orange vs amber clash | Sage vs open-green clash |
| Works without photos | **Yes**: typographic covers | Yes | Partly (relies on illustration) |
| Map legibility | **Good**: indigo and peach read on muted basemaps | Good on dark only | Sage pins get lost on parks |
| Accessibility (AA) | **Indigo passes as fill and text** | Passes | Primary fails as text |
| Effort on current architecture | Tokens + primitives + a few new components | Same + square-corner rework | Same + illustration set |

## 2. Recommendation: A. "The Radius", with two borrowings

Choose **Editorial Indigo / The Radius**. It is the only direction that is
both new and ownable, editorial and calm, and that keeps status colours and
contrast sound in both themes.

Borrow from **B**: *answers as signal numerals*. Distance, closing time,
fee and count are set in a tabular display style, so a list scans like a
departures board.

Borrow from **C**: *warmth*. Paper neutrals have a slight warm cast, sage
and stone are allowed as quiet surface tints (never for status or text), and
corners stay soft.

---

## 3. Proposed brand identity

### 3.1 Name and wordmark

- **حواليك**, set in Alexandria (heavy weight), tight letter-fit, in
  ink (light) or paper (dark), **never in the indigo by default**. The brand
  colour belongs to the arc mark and to actions.
- **The mark: "the dot and the arc".** The two dots under the ي of حواليك
  are the natural point to hang the identity on. One of them becomes the
  peach "you" dot, and a quarter-arc in indigo sweeps around it. It works
  as a standalone symbol (app icon, splash, map "you" puck) without a
  map pin.
- **Hawaleak** (Latin), set in Manrope ExtraBold. It's used only where English
  is needed (stores, web, future English UI) and follows the same dot-and-arc.
- **App icon:** indigo field, paper arc, peach dot. No gradients, no glow.
  *(Native asset: can only ship with the M5 native build.)*

### 3.2 Graphic motifs

| Motif | Where | Meaning |
| :--- | :--- | :--- |
| **Arc** (90°–270° ring segment, 2–3 px) | Home hero frame, distance on cards, selected map pin, pull-to-refresh, loader | "within reach" |
| **Peach dot** | User location puck, "near you" markers, active-tab indicator | "you" |
| **Hairline rule** | Between sections and list items, instead of boxes | editorial structure |
| **Display numeral** | Distance, closes-at, fee, counts | "the answer" |
| **Typographic cover** | Place without a photo: big category word + name on a category tint, with an arc | dignified absence, not an error |

No map pins as a brand element, no gradients, no glass or blur (the
existing rule stays).

### 3.3 Palette (refined from the exploration values)

Contrast ratios are computed (WCAG 2.x); final values will be locked by
`tokens.spec.ts` in Phase 2.

**Brand and accents**

| Token | Light | Dark | Use | Checked |
| :--- | :--- | :--- | :--- | :--- |
| `brand` (fill) | `#5555E8` | `#5B5BEB` | Primary action fill, active states | white on it: 5.45 / 5.07 ✓ |
| `brandText` | `#4646D6` | `#9B9BFF` | Indigo text, links, icons, focus ring | 6.04 on paper / 7.19 on ink ✓ |
| `brandSoft` | indigo 10% on paper | indigo 18% on ink | Selected chip, active tab background | text on it is `ink` |
| `accent` (Peach) | `#F4A77A` | `#F4A77A` | "You" dot, highlights, context-card band | **Fill only, with ink text** (8.99); never text on paper (1.76) |
| `sage` | `#A6B49B` | darker sage | Decorative surface tint only | Never text, never status |
| `stone` | `#D9D5CC` | — | Hairlines, inactive marks (light) | Non-text |

**Neutrals**

| Token | Light | Dark | Checked |
| :--- | :--- | :--- | :--- |
| `canvas` | `#F5F2EB` Paper | `#171725` Midnight Ink | — |
| `surface` | `#FFFDF8` | `#1F1F31` | — |
| `surface2` | `#EDE9E0` | `#28283D` | — |
| `ink` | `#171725` | `#F5F2EB` | 15.8 ✓ |
| `ink2` | `#4E4B5E` | `#A9A6BC` | 7.54 / 6.07 on surface2 ✓ |
| `ink3` | `#6A667C` | ≈`#9A97AE` (tune) | 4.56 on surface2 ✓ / dark needs tuning (`#8F8CA3` gives 4.41 ✗) |

The light text ink *is* the dark canvas. One colour runs through both
themes, which is what makes them feel related without being inverted.

**Semantic** (status keeps its existing meaning)

| Token | Light | Dark | Note |
| :--- | :--- | :--- | :--- |
| `open` / success | `#13753A` | `#4ADE80` | Kept; 4.77 on surface2 ✓ |
| `closingSoon` / warning | `#A84D08` | `#FBBF24` | Kept; 4.65 ✓ |
| `closed` | = `ink3` | = `ink3` | **Grey, hollow dot**, kept |
| `danger` / error | `#B42318` | `#F87171` | Kept |
| `info` | **`#0E6E73`** (deep teal) | `#5EC4C8` | **Changed**: the old blue sits too close to the new indigo brand. 5.37 / 6.98 ✓ |
| `disabled` | `ink3` at 40% + `surface2` fill | same | Never conveyed by colour alone |

**Category tints** need a rework, not just a recolour. The clinic tint is
indigo today, which would collide with the brand. Proposal: one harmonised
family at equal lightness, derived from the four supporting colours (teal,
terracotta, olive-sage, plum, ochre, slate), with icons on tints as now (3:1
for glyphs, labels in ink). They'll be specified and contrast-checked in
Phase 2, including keeping the pharmacy tint clearly apart from the new
teal `info`.

**Map:** a custom Mapbox style per scheme (paper basemap with stone roads
and sage parks for light, ink basemap with muted indigo-grey roads for dark),
so pins and the peach "you" puck carry the colour. The fallback stays
`light-v11`/`dark-v11`.

### 3.4 Typography (proposal)

| Role | Arabic | Latin (when English exists) |
| :--- | :--- | :--- |
| Display, headings, wordmark, numerals | **Alexandria** 500/700/800 | Manrope 700/800 |
| Body, labels, captions | **IBM Plex Sans Arabic** 400/500/600 (kept) | Manrope 400/500/600 |

Why not Alexandria everywhere: it's superb at 20 pt and up, but its wide,
geometric forms cost line length and legibility at 13–16 pt, which is
where the readers who most need help read. Plex Sans Arabic is already loaded,
proven at small sizes, and pairs well under a geometric display face. That
makes two Arabic families, three weights each, through the existing
`useFonts` gate, and the change is OTA-safe.

Draft scale (Arabic, sizes / line heights; English gets its own tighter
line heights in Phase 2):

| Token | Family | Size / line | Use |
| :--- | :--- | :--- | :--- |
| `display` | Alexandria 800 | 40 / 52 | Home question, empty-state headline |
| `largeHeading` | Alexandria 700 | 30 / 42 | Screen titles, place name on profile |
| `heading` | Alexandria 700 | 22 / 32 | Section heads |
| `sectionHeading` | Alexandria 500 | 17 / 26 | Card titles, list group heads |
| `bodyLarge` | Plex 400 | 18 / 30 | Lead text, owner tool instructions |
| `body` | Plex 400 | 16 / 26 | Reading text |
| `bodySmall` | Plex 400 | 14 / 22 | Secondary lines |
| `caption` | Plex 400 | 13 / 20 | Hints, dates |
| `label` | Plex 600 | 14 / 20 | Buttons, chips, fields |
| `numeral` / `numeralLarge` | Alexandria 700, tabular | 16 / 20, 28 / 32 | Distance, time, fee, counts (Western digits, LTR-isolated, as today) |

Arabic body keeps line height ≥ 1.6. No letter-spacing on Arabic (it breaks
joining); slight tracking is allowed on Latin display only.

### 3.5 Motion language (draft)

The **arc sweep** is the signature. It's a 240 ms ease-out on pull-to-refresh,
loading, and pin selection (the ring draws around the pin). Save is a dot
that fills with a small spring. Chips cross-fade their fill in 120 ms. Sheets
keep the current slide. Everything collapses to instant under reduced
motion, as Sheet, Toast and Skeleton already do. There's no decorative
looping animation.

---

## 4. What the reference screen (Home) becomes

Within the agreed structure (search + categories + one card + open now):

```
┌────────────────────────────────────┐
│ حواليك◦                فاقوس ▾  │  masthead: wordmark + area as "issue"
│                                    │
│ محتاج                              │  display 40, two lines, start-aligned,
│ إيه؟ ◜                             │  an indigo arc opens around it
│ ┌──────────────────────────────┐   │
│ │ 🔍  دوا، أكل، دكتور…           │   │  search: tall, paper-white, ink border,
│ └──────────────────────────────┘   │  the one strong object on the page
│ ──────────────────────────────     │  hairline
│ ┌────────────┐ ┌─────┐ ┌─────┐     │  category index: asymmetric,
│ │ صيدليات     │ │دكاترة│ │مطاعم│     │  the time-relevant type is large
│ │   💊  ◜     │ └─────┘ └─────┘     │  (pharmacies at night, doctors by day)
│ └────────────┘                     │
│ ▌بالليل                            │  feature band (peach edge): the one
│ ▌٤ صيدليات فاتحة دلوقتي حواليك  →   │  contextual card, set as a headline
│ ──────────────────────────────     │
│ فاتح دلوقتي قريب منك                 │  list: no boxes, rules between rows,
│ صيدلية الشفاء          ٣٥٠ م  [📞]  │  the answer in display numerals
│ ● فاتح · يقفل ٢ ص                    │
│ ─────                              │
│ …                                  │
└────────────────────────────────────┘
```

(Digits shown in Arabic-Indic above only for the sketch; the app keeps its
current Western digits unless decided otherwise. See question 6.)

Light: paper canvas, ink type, indigo arc and actions, peach band.
Dark: ink canvas, paper type, lighter indigo arc, peach band dimmed to 85%.

---

## 5. Questions to settle before Phase 2

1. **English / LTR scope.** The app is Arabic-only (~1,250 hard-coded
   strings). Options: (a) redesign Arabic-only and keep components
   direction-safe, so English can come later (recommended); (b) add i18n +
   English as part of the redesign, which is a large separate track with
   new copy and a language setting.
2. **Web scope.** The tokens are shared with landing, admin and
   `@hawaleak/ui`. Options: (a) rebrand everything together (one identity;
   the web needs its own pass); (b) mobile first with a separate mobile
   palette in `@hawaleak/tokens`, then the web follows (recommended); (c)
   mobile only, web stays "Quiet Heritage" indefinitely.
3. **Timing against the pilot.** A radical redesign isn't in the Faqous
   plan, and Sprint 6 is the closed beta. Should it (a) replace Sprint 6's
   design pass and ship before the beta, (b) run after the Week-13 review, or
   (c) run in parallel on a branch, then ship after the beta?
4. **The agreed UX contract.** Do you confirm that the redesign keeps
   ux-flow's structure (4 tabs, calm home with one contextual card, one card
   pattern, no reels/trending/collections on home)? Or do you want to
   revisit it? A revisit would need product decisions and probably an ADR.
5. **New functionality the brief mentions.** Search history/suggestions,
   saved **collections**, and share aren't built. Should they stay out
   (pure visual redesign), or be scoped as small, separately approved
   additions (device-local history and share are small; collections are
   not)?
6. **Numerals.** Keep Western digits (current, and what most Egyptian
   apps use for prices and times), or switch to Arabic-Indic in Arabic UI?
7. **Fonts.** Alexandria (display) + Plex Sans Arabic (body), as proposed,
   or Alexandria everywhere? This adds the `@expo-google-fonts/alexandria`
   dependency (and Manrope only if English is in scope).
8. **Custom Mapbox style.** OK to create custom light/dark styles in
   Mapbox Studio (needs your Mapbox account; style URLs only, no code
   dependency)?
9. **App icon and splash.** OK to design them now and hold them for the
   M5 native build, with in-app identity shipping by OTA first?
10. **Design doc and ADR.** The new system supersedes
    `docs/design/README.md` ("Quiet Heritage"), including the "brand colour
    for the one primary action only" rule. Should this be recorded as an
    ADR?

---

## 6. Decisions (founder, 2026-12-11)

| # | Question | Decision |
| :--- | :--- | :--- |
| 1 | English / LTR | Arabic-only; components direction-safe; English later as its own track |
| 2 | Web scope | Mobile first; a separate `mada*` palette in `@hawaleak/tokens`; the web stays Quiet Heritage |
| 3 | Timing | **Ship before the closed beta**, replacing Sprint 6's design pass |
| 4 | ux-flow | Kept as agreed |
| 5 | New features | Visual only: no history, share or collections |
| 6 | Numerals | Western digits |
| 7 | Fonts | Alexandria (display) + IBM Plex Sans Arabic (body) |
| 8 | Mapbox | Custom light/dark styles (founder's account) |
| 9 | Icon / splash | Design now, ship with the M5 native build |
| 10 | Record | [ADR-048](../decisions/ADR-048.md) |

Direction A is called **Mada (المدى, "the reach")** from here on, so it
isn't confused with the `radius` token scale.

