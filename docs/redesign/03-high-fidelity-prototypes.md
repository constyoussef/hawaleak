# 03 — High-fidelity prototypes (redesign, Phase 3)

Status: **Home: for review** (2026-12-11). Other screens follow after Home
is approved.

Prototype canvas (private to the founder until shared):
https://claude.ai/artifact/AQHhn8J4WtLNJ72w8jSe8y

The canvas is drawn in HTML with the real Mada values from
`@hawaleak/tokens` (`madaPalettes`, `madaColorKeys`, `madaTypeScale`) and
the real fonts (Alexandria, IBM Plex Sans Arabic). It renders right to left,
which Expo Go can't show (see `02-design-system.md` §8). It's a prototype,
not app code: Phase 4 builds the primitives, and Phase 5 builds the screens.

## 1. What the canvas shows

| Artboard | Theme | Moment | State |
| :--- | :--- | :--- | :--- |
| Home · ready | light | night | places open, pharmacy band |
| Home · ready | dark | day | places open, doctors band |
| Loading | light | — | tile and row skeletons |
| Nothing open now | dark | night | tiles, no band, empty state |
| Error | light | — | the area failed to load |
| Outside the area | light | — | `NoAreaPanel` (GPS outside every area) |

The first artboard's **Tweaks** tab switches theme, moment and state, so any
combination can be checked.

**Content.** Place names come from the dev-only Faqous test set
(`apps/api/prisma/demo/faqous.json`, fictional). Distances, closing times
and the doctor count are sample values. Category names, icons and colours
are the real seeded categories (`categories_as_data` migration). All copy
is today's app copy, apart from the change noted in §3.5.

## 2. Home, top to bottom

The structure is the agreed ux-flow, and nothing was added: masthead, search,
category index, one contextual card and the open-now list.

1. **Masthead.** The wordmark حواليك is in Alexandria ExtraBold 26 in ink,
   with the dot-and-arc mark (indigo arc, peach dot). The area chip sits at the
   end: a `surface` pill with a hairline border, a peach dot and the area
   name in `label` `ink2`, plus a chevron. It replaces today's bare pin icon
   and text.
2. **Headline.** محتاج إيه؟ in `display` (Alexandria 800, 40/52), with the
   large arc and peach dot at the end edge. This is the one editorial gesture
   on the screen.
3. **Search.** This is the strongest object on the page: `surface`, radius
   `lg` (20), height 56, hairline border and `card` elevation. The glyph is
   `ink2` and the placeholder `ink3`. It still opens `/search`.
4. **Category index.** A hairline rule sits above a 4-column grid. The
   **time-relevant type takes the first slot and spans two columns**:
   pharmacies at night, doctors by day. The rest keep their seeded `sort`
   order. A large tile has its glyph at the top, the name in
   `sectionHeading`, and a faint arc in the category colour. A small tile has
   a 40 glyph disc with the name in `label`. Tiles are `surface` with
   radius 20 and a hairline.
5. **Contextual band** (`ContextBand`, new). It's a `warmSoft` block with
   radius 20, a `warm` arc motif and a round `warm` "go" button.
   - The kicker (بالليل / النهارده) has a moon or sun glyph.
   - The headline is in `heading` (22/32).
   - At night it shows the first open pharmacy and its status, as
     `NightPharmacyCard` does today.
   - By day it shows the doctor count as `numeralLarge`. `DoctorsTodayCard`
     already shows the total, so no new data is needed.
6. **Open now near you.** The `sectionHeading` title is followed by "الكل"
   in `brandText`. Rows have no card surface: hairlines run between them. Each
   row has:
   - the category glyph disc (40)
   - the name in `headline`, with the status dot and status words underneath
     in the status colour
   - the distance as a **numeral** (Alexandria 700) with the unit in `micro`
   - the call button (44, `surface2`)
7. **Tab bar.** A `surface` bar with a hairline top and `raised` elevation.
   The active tab gets a `brandSoft` pill behind a filled glyph, a
   `brandText` label and the peach "you" dot. Inactive tabs are outline
   glyphs in `ink2`.

**States**
- **Loading:** `surface2` skeletons shaped like the real tiles and rows,
  including the large first tile.
- **Nothing open:** the band is absent (as today: the card renders nothing
  when nothing is open). It shows the arc graphic, then the line in
  `heading`, the helper, and a primary pill "ابحث".
- **Error:** a `dangerSoft` disc with a `danger` glyph, today's copy,
  and a secondary pill "إعادة المحاولة". It uses `role=alert`.
- **Outside the area:** an arc with an indigo centre and the peach dot
  *outside* it ("you're outside the radius"), then a `largeHeading` title,
  today's helper, and the area as a row with its distance numeral.

## 3. Changes from today, and departures from the Phase 2 spec

These are what to look at in review. Each is visual or a layout order. None
changes data, the API or navigation.

1. **The large tile is promoted to first.** Today the tiles keep a fixed
   order with doctors after clinics. In the prototype the time-relevant tile
   moves to the start, using the same Cairo-hour rule (`isDoctorsCardHours`)
   that already picks the context card.
2. **Distance moves up.** It goes from the second line to the end of the
   first line, as a numeral. That makes it the "answer" on the row
   (ux-flow: distance and open status come first).
3. **The context band has no coloured start edge.** The Phase 2 spec
   (§7, "Editorial card") said "4 px `warm` start edge". A coloured edge
   stripe reads as a generic card trope, so the prototype uses the brand's
   arc motif and a round `warm` go button instead. `02-design-system.md`
   is updated to match.
4. **The area chip's peach dot.** The prototype shows it on a
   GPS-derived area. In code it appears only when the area came from GPS,
   not from a manual choice, as already specced.
5. **Error copy is kept as today** ("تعذر تحميل البيانات" /
   "إعادة المحاولة"). The spec's "حاول تاني" is dropped, because it would be
   a copy change, not a visual one.
6. **No headline count on the night band.** The Phase 1 sketch showed
   "٤ صيدليات فاتحة". The card fetches one pharmacy today, so the
   prototype keeps today's content (the first open pharmacy and its
   status). Showing a count is a small data change, left for a later
   decision.

## 4. Checks done on the prototype

- **Colours** are only Mada tokens, and every text pair is from the
  AA-tested set (`tokens.spec.ts`).
- **Category glyphs** are the tested ≥ 3:1 colours on 12% / 16% tints.
- **Targets** are ≥ 44 for the area chip, the call buttons, "الكل" and the
  tabs. Tiles are 96 tall.
- **Status** is shown by colour + dot + words.
- **RTL:** the first tab and the first tile sit on the right, and the
  "go" chevrons point left.

Not checkable in HTML: Dynamic Type at 1.3×/2×, VoiceOver order, and
reduced motion. These are covered in Phase 5/6 on the device.

## 5. Next

After Home is approved:
- **Prototypes for:** place profile (photo and typographic cover), the
  map with its place card, search results, saved, and one owner screen.
- **Phase 4:** the primitives these need: `Wordmark`, `Arc`, `Numeral`,
  `ContextBand`, plus the restyles listed in `02-design-system.md` §7.
