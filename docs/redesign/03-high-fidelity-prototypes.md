# 03 — High-fidelity prototypes (redesign, Phase 3)

Status: **Home approved** (2026-12-11). The place page for every category,
plus the consumer, owner and staff screens, are **for review** (§6–§9).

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

## 5. Canvas pages

| Page | Artboards |
| :--- | :--- |
| Home | 2 ready screens + 4 states (§1) |
| Place page by category | pharmacy (photo cover), restaurant, clinic, cafe (dark), barbershop, gym (dark) |
| Consumer screens | category list, search results, map with a selected place, saved, account (حسابي), doctor profile |
| Owner (مكاني) | place control, "closed until…" sheet, hours editor, طلباتي |
| Staff (إضافة سريعة) | quick add, إضافاتي |

All copy is today's app copy, taken from the screens' source. The sample
content is: seed place names, distances, times, two doctors' names and fees,
a search query, and a reviewer's question.

## 6. Place page: one layout, every category

- **Cover.**
  - With a photo, the cover is full-bleed (4:3) and the back and save
    buttons sit on an ink veil.
  - Without one, the cover is **typographic**: the category tint, the
    category word at 128 pt and 10%, an arc, and the icon on a `surface`
    disc. Most pilot places have no photo, so this is the cover people will
    usually see.
- **Kicker + name.** A category dot plus the category name (`ink2`), then the
  name in `largeHeading`.
- **Status block (the answer).** Hairlines above and below. The status dot
  and words sit in the status colour (hollow dot = closed), with today's
  hours under them. The distance is `numeralLarge` on the end side.
- **Sections in today's order:**
  1. المواعيد (today and tomorrow, then "كل أيام الأسبوع")
  2. الخدمات / تفاصيل (a seeded attribute is a tinted check; a choice
     shows its value on the end side)
  3. بيقدّم
  4. المنيو
  5. الدكاترة
  6. العنوان with الاتجاهات
  7. the claim card
  8. آخر تحديث
- **What changes by category is data only:**
  - **Restaurant:** cuisine/price, offerings, the menu row.
  - **Clinic:** the doctors list (TodayLine + fee as a numeral).
  - **Cafe, barbershop, gym:** their seeded attributes.
- **Sticky action bar.** اتصل (primary, wider) · واتساب · الاتجاهات
  (secondary pills).

## 7. Consumer screens

- **Category list.**
  - Title in `display` with the count as a numeral.
  - Chips: selected = `brandSoft` + check.
  - Rows use the list variant: no glyph disc, a meta line, and the call
    button.
- **Search.**
  - The focused field has a 2 px indigo border and a clear button.
  - Results are grouped under دكاترة (with "كل النتايج") and أماكن.
- **Map.** It's drawn by hand (not Mapbox) to show the marker rules:
  - category-coloured pins, grey when closed
  - an ink cluster with a count
  - the selected pin is 36 with an indigo arc
  - the peach "you" dot with a halo
  - the floating card is `surface`, radius 24, with a numeral distance and
    actions

  Custom Mapbox styles are still a separate, later task.
- **Saved.** Same rows. The trailing action is the filled bookmark
  (remove).
- **Account.** The appearance control is a pill segmented control. "أنا
  صاحب مكان" is a card with a warm icon, and staff entry is a plain row.
- **Doctor profile.** It shows:
  - an initial avatar in the clinic tint
  - a practice card with TodayLine, the fee as a numeral and the week
  - a sticky "اتصل للحجز" bar

## 8. Owner screens

- **Place control.** The status is the hero: "فاتح دلوقتي" at 30 pt on
  `openSoft` with a large switch, and "دوس لو هتقفل" under it. The override
  shows as a banner with "رجّع للمواعيد العادية". Rows below are hours,
  numbers, photos, details, and offerings/delivery.
- **"Closed until…" sheet.** The three real presets. The selected one is
  `brandSoft` with a 2 px indigo border, then "تمام".
- **Hours editor.** One row per day: two time fields and a switch. A closed
  day reads مقفول. Exceptions come next, and the bottom bar has "حفظ".
- **طلباتي.** One card per claim, with a soft status pill:
  - "محتاجين منك معلومة" (amber), with the team's question and "رد على
    الفريق"
  - "بيتراجع" (slate)
  - "اتقبل" (green)

## 9. Staff screens

- **Quick add.** One long form. Its order is:
  1. type tiles (3 columns, selected = `brandSoft`)
  2. GPS accuracy, with "تحديث الموقع"
  3. the nearby-duplicate warning banner, shown before any typing
  4. the dashed camera slot "صوّر الواجهة واليافطة"
  5. name fields (focused = 2 px indigo)
  6. phone, then the WhatsApp switch
  7. hours

  The bottom bar holds "حفظ المكان".
- **إضافاتي.** This week's entries, each with an edit glyph, plus a sticky
  "ضيف مكان".

## 10. Notes for review

1. **Status pills on owner claims** use the status soft fills (amber /
   slate / green). These pairs are already AA-tested.
2. **The phone field label** "رقم التليفون" and the count wording "3 أماكن"
   are placeholders. Phase 5 uses whatever the screens say today.
3. **Next:** Phase 4 builds the primitives these screens need: `Wordmark`,
   `Arc`, `Numeral`, `ContextBand`, the typographic `PlaceCover`, and the
   restyles in `02-design-system.md` §7.
