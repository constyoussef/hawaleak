# 02 — Design system "Mada / المدى" (redesign, Phase 2)

Status: **Approved direction, tokens in implementation** (2026-12-11).
Recorded in [ADR-048](../decisions/ADR-048.md). Builds on
[`01-visual-exploration.md`](./01-visual-exploration.md) (direction A, "The
Radius", renamed **Mada**, المدى, "the reach", to avoid clashing with the
`radius` token scale).

> **Amended 2026-12-16 ([ADR-057](../decisions/ADR-057.md)).** Each mobile
> app now takes its action colour and palette from its own logo (Consumer
> orange `#FA661C` with dark text, Business blue `#1A5EE6`, Delivery lime
> with navy text). Indigo is no longer the action colour, and the "Paper"
> canvas and the "no glass" rule no longer apply to Consumer. Restaurants
> keep the "Ember" glass look inside their category world
> ([ADR-058](../decisions/ADR-058.md)). Fonts, type scale, Arabic-only,
> Western digits, status colours and meanings, and the AA rules below stay.
> The Consumer palette is in section 12 and the category worlds in section
> 13. The colour sections (2.x) still describe Mada for Business and
> Delivery until their palettes land.

Scope: **the mobile app.** The web apps (landing, admin, `@hawaleak/ui`)
stay on "Quiet Heritage" ([`docs/design/README.md`](../design/README.md))
until their own pass. Both palettes live side by side in `@hawaleak/tokens`.

Every contrast figure below was computed (WCAG 2.x) and is enforced by
`packages/tokens/src/tokens.spec.ts`.

---

## 1. Principles

1. **Editorial in form, not in volume.** Hierarchy comes from type, margins,
   hairline rules and display numerals, not from more content, more cards
   or more colour. The ux-flow structure stays (4 tabs, calm home, one
   contextual card, one card pattern).
2. **The answer is the headline.** Open/closed, closes-at, distance and fee are
   the biggest things in a row, after the name.
3. **Indigo means "act" or "you are here in the app"** (Mada values; the Consumer app's action colour is orange since ADR-057, see §12). Primary action,
   selection, focus and links. It never means status.
4. **Peach means "you".** User location, "near you", the time-of-day band.
   It's a fill only and never carries text by itself.
5. **Status keeps its meaning everywhere:** open green, closing-soon amber,
   closed **grey with a hollow dot**, error red, always with words.
6. **Fewer boxes.** Lists are rows on the canvas separated by hairlines.
   Surfaces are for things that float (sheets, the map card, the search
   field) or that are tappable as a whole (category tiles).
7. **No invented data. No glass on regular screens.** Glass is allowed only in worlds that choose it (§11, §13, ADR-057/058).

## 2. Colour

### 2.1 Light: "paper and ink"

| Token | Value | Use | Contrast |
| :--- | :--- | :--- | :--- |
| `canvas` | `#F5F2EB` Paper | Screen background | — |
| `surface` | `#FFFDF8` | Search field, sheets, floating cards | — |
| `surface2` | `#EDE9E0` | Pressed rows, inner panels, skeleton | — |
| `surface3` | `#E3DED3` | Skeleton highlight, tracks | — |
| `separator` | `#D9D5CC` Stone | Hairline rules, borders | — |
| `ink` | `#171725` | Primary text | 15.8 / 17.4 / 14.6 |
| `ink2` | `#4E4B5E` | Secondary text | 7.5 / 8.3 / 7.0 |
| `ink3` | `#6A667C` | Hints, closed | 4.9 / 5.4 / 4.6 |
| `brand` | `#5555E8` Electric Indigo | Primary fills | white on it 5.45 |
| `brandText` | `#4646D6` | Indigo text, icons, focus ring | 6.0 / 6.7 / 5.6 |
| `brandPressed` | `#4444CC` | Pressed primary | — |
| `onBrand` | `#FFFFFF` | Text on `brand` | — |
| `brandSoft` | `#E6E5F8` | Selected chip, active tab pill | ink 14.3, brandText 5.45 |
| `warm` | `#F4A77A` Peach | "You" dot, time band, highlights | **fill only**; ink on it 9.0 |
| `warmSoft` | `#F9DCC8` | Large warm areas (context card) | ink on it |
| `onWarm` | `#171725` | Text on `warm` | 9.0 |
| `sage` | `#A6B49B` | Decorative tint only | never text, never status |
| `open` / `openSoft` | `#13753A` / `#E4EFE3` | Open now | 5.2 / 5.7 / 4.8; 4.9 on soft |
| `closingSoon` / `…Soft` | `#A84D08` / `#F8EAD9` | Closing soon, warnings | 5.0 / 5.5 / 4.7; 4.8 on soft |
| `closed` | `#6A667C` (= ink3) | Closed | as ink3 |
| `danger` / `dangerSoft` | `#B42318` / `#F8E4E0` | Errors, destructive | 5.9 / 6.5 / 5.4; 5.4 on soft |
| `info` / `infoSoft` | `#3F5560` / `#E3E9EC` | Neutral information | 7.0 / 7.7 / 6.5; 6.4 on soft |

(Contrast triplets are on canvas / surface / surface2.)

### 2.2 Dark: "ink and lamplight"

Designed separately, not inverted. The light theme's ink becomes the canvas.
Indigo lifts to a lamplit `#9B9BFF` for text. Peach stays the same warm fill.

| Token | Value | Contrast |
| :--- | :--- | :--- |
| `canvas` | `#171725` Midnight Ink | — |
| `surface` | `#1F1F31` | — |
| `surface2` | `#28283D` | — |
| `surface3` | `#323249` | — |
| `separator` | `#34344C` | — |
| `ink` | `#F5F2EB` | 15.8 / 14.5 / 12.9 |
| `ink2` | `#A9A6BC` | 7.5 / 6.8 / 6.1 |
| `ink3` | `#9592A9` | 5.9 / — / 4.8 |
| `brand` | `#5B5BEB` | white on it 5.07 |
| `brandText` | `#9B9BFF` | 7.2 / 6.6 / 5.8 |
| `brandPressed` | `#4B4BD6` | — |
| `onBrand` | `#FFFFFF` | — |
| `brandSoft` | `#2A2A55` | ink 12.0, brandText 5.5 |
| `warm` / `onWarm` | `#F4A77A` / `#171725` | 9.0 |
| `warmSoft` | `#4A3226` | ink on it |
| `sage` | `#7E8C74` | decorative |
| `open` / `openSoft` | `#4ADE80` / `#183324` | 10.2 / 9.3 / 8.3; 7.8 on soft |
| `closingSoon` / `…Soft` | `#FBBF24` / `#3A2E14` | 10.6 / 9.7 / 8.6; 8.0 on soft |
| `closed` | `#9592A9` | as ink3 |
| `danger` / `dangerSoft` | `#F87171` / `#3D1E25` | 6.4 / 5.9 / 5.2; 5.4 on soft |
| `info` / `infoSoft` | `#9FB6C2` / `#1E2A33` | 8.4 / 7.7 / 6.8; 6.9 on soft |

`info` moved from blue to a cool slate so it can't be read as the indigo
brand. `disabled` is `ink3` text on `surface2`, always with a non-colour cue
(dimmed label, no chevron, `accessibilityState.disabled`).

### 2.3 Category tints

Category colours are **data**: each category row stores a `colorKey`
(`teal | blue | orange | brown | violet | olive | indigo | cyan`). The key
names are stable ids; Mada re-tunes their hues to sit on paper and ink and
to stay apart from the brand and the status colours.

| Key | Used by (pilot) | Light fg | Dark fg | Glyph contrast (canvas) |
| :--- | :--- | :--- | :--- | :--- |
| `teal` | Pharmacy | `#0F766E` | `#2DD4BF` | 4.9 / 9.5 |
| `indigo` | Clinic | **`#A83E6B` berry** | `#E68AB0` | 5.3 / 7.3 |
| `orange` | Restaurant | `#B5452A` terracotta | `#F28A6E` | 4.9 / 7.3 |
| `brown` | Café | `#8B5E3C` | `#C8A07E` | 5.0 / 7.4 |
| `violet` | Barbershop | `#7A3E9D` plum | `#C79BE0` | 6.3 / 7.8 |
| `olive` | Gym | `#5E7A2E` | `#B5CF7A` | 4.4 / 10.3 |
| `blue` | — | `#2F5D8A` steel | `#8DB4DC` | 6.2 / 8.2 |
| `cyan` | — | `#0E7490` | `#67E8F9` | 4.8 / 12.2 |

- `bg` = `fg` at 12% (light) / 16% (dark), as today.
- Glyphs need ≥ 3:1 (tested). Labels on a tint are `ink`, as today.
- **`indigo` renders as berry on mobile.** The key name can't change without a
  data migration, and an indigo clinic tint would read as the brand. Until
  the web's own pass, clinics are indigo on the web and berry in the app.
  This is a known, temporary mismatch.

### 2.4 Media (over photos)

Unchanged in role. Scrims and veils are tinted with Midnight Ink
(`rgba(23, 23, 37, …)`) instead of warm black, so photo overlays belong to
the palette.

### 2.5 Map

- Pins: category `fg`; closed/unknown = `closed`; selected pin gets a
  `brand` ring drawn as an **arc** (see motion).
- "You" puck: `warm` dot, `surface` ring, soft `warm` halo.
- Basemap: custom Mapbox styles per scheme, later (paper/stone/sage for light,
  ink/indigo-grey for dark). Until they exist, the code keeps `light-v11` /
  `dark-v11`. The style URL will be configuration in `lib/mapbox.ts`.

## 3. Typography

Two Arabic families, each in its role:

| Family | Package | Weights loaded | Role |
| :--- | :--- | :--- | :--- |
| **Alexandria** | `@expo-google-fonts/alexandria` | 500, 700, 800 | Display, headings, wordmark, numerals |
| **IBM Plex Sans Arabic** | `@expo-google-fonts/ibm-plex-sans-arabic` (kept) | 400, 500, 600 (700 kept loaded for legacy) | Body, labels, captions, forms |

Each weight is its own family name on mobile (never `fontWeight`). Both
families ship as JS assets through `useFonts`, so they're OTA-safe.

### 3.1 Scale (Arabic)

| Variant | Family · weight | Size / line | Use |
| :--- | :--- | :--- | :--- |
| `display` | Alexandria 800 | 40 / 52 | Home question, big empty-state lines |
| `largeHeading` | Alexandria 700 | 30 / 42 | Screen titles, place name |
| `heading` | Alexandria 700 | 22 / 32 | Section heads |
| `sectionHeading` | Alexandria 500 | 18 / 28 | Card titles, group heads, sheet titles |
| `headline` | Plex 600 | 16 / 24 | List item names |
| `bodyLarge` | Plex 400 | 18 / 30 | Lead text, owner-tool instructions |
| `body` | Plex 400 | 16 / 26 | Reading text |
| `bodySmall` | Plex 400 | 14 / 22 | Secondary lines |
| `label` | Plex 600 | 14 / 20 | Buttons, chips, field labels |
| `caption` | Plex 400 | 13 / 20 | Hints, dates |
| `micro` | Plex 500 | 12 / 16 | Badges |
| `numeral` | Alexandria 700 | 16 / 20 | Distance, time, fee in rows |
| `numeralLarge` | Alexandria 700 | 28 / 32 | The answer on a profile or context card |

**Legacy names** keep working, mapped to the closest Mada variant, so
existing screens render before they're redesigned:
`largeTitle → largeHeading`, `title1`/`title → heading`,
`title2 → sectionHeading`, `callout → bodySmall`. `headline`, `body`,
`label`, `caption` and `micro` keep their names. Screens move to the new
names as they're redesigned (Phase 5). Once none uses a legacy name, the
aliases go.

### 3.2 Rules

- Arabic body line height ≥ 1.6; Arabic display ≥ 1.3.
- **No letter-spacing on Arabic** (it breaks joining). Latin display may
  track −1%.
- **Digits are Western** and LTR-isolated inside Arabic, as today
  (`lib/format.ts`). Numerals use `numeral*` variants. Tabular figures via
  `fontVariant: ['tabular-nums']` where the font supports them (verify
  Alexandria in Phase 4; if it doesn't, the variants still work, only
  without fixed widths).
- Truncation: names 2 lines max in lists, 1 line in chips and map cards;
  never truncate a status or a number.
- Font scaling: honour the system setting. `dense` caps at 1.3 only for
  chips, tabs and badges, as today.
- **English** (later, decision Q1): Manrope 400–800 with its own line
  heights (body 1.5). The scale keeps sizes and gets its own `lineHeight`
  per locale. Not loaded until English exists.

## 4. Space, radius, elevation, borders

- **Space:** unchanged 4-point scale (`hair 2 … max 64`). Screen margin
  `lg` (16) on phones under 360 dp wide, `xl` (20) otherwise. Section gap
  `xxxl` (32). The editorial rhythm comes from consistent large section
  gaps, not from padding inside cards.
- **Radius:** unchanged scale (`xs 6 · sm 10 · md 14 · lg 20 · xl 24 ·
  pill`). Usage changes:
  - buttons, chips, tab indicator: `pill`
  - search field: `lg`
  - category tiles: `lg`; sheets: `xl` top corners
  - list rows: **no radius, no surface** (hairlines)
  - thumbnails: `md`; place cover: none (full bleed) or `lg` when inset
- **Elevation** (Mada values; surfaces stay opaque):

  | Level | Light (shadow `#171725`) | Dark (shadow `#000000`) | Use |
  | :--- | :--- | :--- | :--- |
  | `card` | 0.05 · r6 · y2 · el2 | 0.35 · r8 · y2 · el2 | Search field, tiles |
  | `raised` | 0.10 · r16 · y6 · el6 | 0.45 · r16 · y6 · el6 | Map card, sticky action bar, tab bar |
  | `overlay` | 0.18 · r28 · y12 · el12 | 0.55 · r28 · y12 · el12 | Sheets, dialogs, toasts |

- **Borders:** 1 px `separator` (hairline). In dark mode a raised surface
  also gets a 1 px `separator` border, because shadows barely read on ink.

## 5. Iconography

- **Ionicons via `@expo/vector-icons`** (kept; no new icon dependency).
  Outline style everywhere; filled only for a *selected* state (active tab,
  saved bookmark). Sizes 16 / 20 / 24 / 28.
- Directional icons flip in RTL (chevrons, back, "go" arrows). Non-directional
  icons never flip.
- Category icons stay literal (ux-flow principle 7), on their tint.
- **Brand glyphs** (wordmark, dot-and-arc mark, arc motif) are drawn as
  components (`Wordmark`, `Arc`) in Phase 4. They need either SVG
  (`react-native-svg`, which is a dependency question for Phase 4) or plain
  `View` borders (an arc is a bordered circle with two transparent sides).
  The default is the no-dependency route.

## 6. Motion

Tokens (`motion` in `@hawaleak/tokens`):

| Token | Value | Use |
| :--- | :--- | :--- |
| `duration.instant` | 0 | Reduced motion |
| `duration.fast` | 120 ms | Chip fill, press feedback |
| `duration.base` | 200 ms | Sheet exit, fades |
| `duration.slow` | 240 ms | Arc sweep, sheet enter |
| `duration.gentle` | 320 ms | Screen-level content reveal |
| `easing.standard` | `cubic-bezier(0.2, 0, 0, 1)` | Most moves |
| `easing.enter` | `cubic-bezier(0, 0, 0, 1)` | Things arriving |
| `easing.exit` | `cubic-bezier(0.4, 0, 1, 1)` | Things leaving |
| `spring.save` | damping 14, stiffness 220 | Bookmark dot fill |

Signature moves:
- **Arc sweep:** a ring segment draws 0 → 270° in `slow`. Used for
  pull-to-refresh, loading, and a selected map pin.
- **Save:** bookmark fills with `spring.save`; a toast confirms (existing
  `useSaveFeedback`).
- **Chip:** fill cross-fades in `fast`.
- **Press:** scale 0.98 + `surface2` fill in `fast` (via `usePress`).
- **Theme switch:** no animation (instant), to avoid flashing the whole UI.

Under reduced motion every duration becomes `instant` and springs are off,
which is the pattern Sheet, Toast and Skeleton already use.

## 7. Components (spec for Phase 4)

All are token-only, light/dark, RTL-first (logical `start`/`end` only),
≥ 44 pt targets, with an `accessibilityLabel` and role. Their **APIs stay
as today** unless noted, so screens keep compiling.

| Component | Mada spec | States |
| :--- | :--- | :--- |
| **Button** | `pill`, height 48 (md) / 56 (lg), `label`. primary = `brand`/`onBrand`; secondary = `surface` + 1 px `ink` border; plain = `brandText`; destructive = `dangerSoft`/`danger` | default, pressed (`brandPressed`, 0.98), disabled, loading (arc spinner) |
| **IconButton** | 44 circle; default = transparent with `ink` glyph; media = ink 55% veil | pressed, disabled |
| **SearchField** | `surface`, `lg` radius, height 56, 1 px `separator`, `card` elevation; search glyph `ink2`; placeholder `ink3` | idle, focused (2 px `brandText` border), filled (clear button) |
| **Chip** | `pill`, height 36, `label`; idle = `surface` + `separator` border; selected = `brandSoft` + `brandText` + check glyph | idle, selected, pressed, disabled |
| **Category tile** | `lg` tile on `surface`, tint glyph 28, `sectionHeading` label. Grid is **asymmetric**: the time-relevant type spans two columns | pressed, loading (skeleton) |
| **Tab bar** | `surface` bar, `raised`, hairline top. Active = filled glyph + `brandSoft` pill behind + `label`; inactive = outline glyph + `ink2` label; the peach dot marks the active tab | — |
| **Header** | No bar on top-level screens (wordmark masthead). Stack screens: back (flips in RTL) + `sectionHeading` title, transparent over canvas | scrolled (hairline appears) |
| **List row / PlaceCard** | No surface; hairline between rows. Line 1: name (`headline`) + distance (`numeral`, end-aligned). Line 2: status dot + status words + "closes 2 AM" (`bodySmall`) + one key attribute. Trailing: call `IconButton`. Closed rows dim to `ink3` and sink | pressed (`surface2`), closed |
| **Editorial (context) card** | `warmSoft` band, `lg` radius, a `warm` arc motif (no coloured edge stripe; see `03-high-fidelity-prototypes.md` §3.3); kicker (`label` + moon/sun glyph), headline sentence (`heading`), a count as `numeralLarge` when the card has one; round `warm` go button | pressed |
| **Status** (StatusPill / dot) | dot 8: filled = open/closing; **hollow = closed**; words always | open, closingSoon, closed |
| **Sheet** | `surface`, `xl` top radius, `overlay`, grabber, `sectionHeading` title | enter/exit per motion |
| **Dialog** (ConfirmDialog) | `surface`, `xl`, `overlay`; names the thing; destructive = destructive button | — |
| **Toast** | inverse surface (`ink` on light, `surface3` on dark), `pill`, `overlay` | announce for accessibility |
| **Skeleton** | `surface2` blocks shaped like the real row (two lines + numeral block); pulse off under reduced motion | — |
| **Empty state** | `display`-sized short line (max 2 lines), `body` helper, one action; an arc graphic instead of a stock icon | — |
| **Error state** | Same composition, `danger` glyph, "حاول تاني" retry | — |
| **Banner** | full-width, `infoSoft`/`closingSoonSoft`/`surface2` (offline), `bodySmall` | — |
| **Location indicator** | Masthead area chip: `ink2` place name + chevron; GPS-derived area shows the peach dot | — |
| **Map marker** | 28 circle, category `fg` fill, `surface` 2 px ring, white glyph; cluster = `ink` circle + `numeral` count; selected = 36 + `brand` arc | default, selected, closed (grey), cluster |
| **Map place card** | `surface`, `xl`, `raised`; name + status line + distance numeral; actions row (call primary, WhatsApp, directions, save) | — |
| **Saved row** | As list row, with the filled bookmark as the trailing action (remove) | — |
| **Place cover** | Photo: full-bleed 4:3, ink scrim at the bottom. **No photo: typographic cover**, category tint field, category word in `display` at 8% opacity, arc motif, icon | — |
| **Forms** (TextField, Toggle, Segmented, ChoiceTiles, HoursEditor…) | Restyle only: `surface` fields, `sm` radius, 1 px `separator`, focus = 2 px `brandText`. Owner/staff tools favour `bodyLarge` and big targets | focus, error (`danger` text + border, `role=alert`), disabled |

New components (Phase 4): `Wordmark`, `Arc`, `Numeral` (a Text preset), `ContextBand`.

## 8. RTL / LTR

- Arabic RTL is the only shipped direction (decision Q1). Components use
  logical properties only, never `left`/`right`, so LTR works later
  without rework.
- Directional icons flip from `I18nManager.isRTL`; numbers, phones, times
  and URLs stay LTR-isolated.
- Asymmetric layouts (category grid, masthead) are defined from the
  **start** edge, so they mirror correctly.
- Horizontal scrollers start at the start edge, and the first item is on
  the right in Arabic.

## 9. Accessibility

- Text: AA (4.5:1) on canvas, surface and surface2 for every text token, in
  both schemes (tested). Glyphs and category marks ≥ 3:1 (tested). On soft
  fills, the status colour reaches 4.5:1 (tested).
- Targets ≥ 44 pt; spacing between adjacent targets ≥ 8.
- Status = colour + shape + words. Selection = colour + glyph (check).
- Every icon-only control has a label; headers have `accessibilityRole="header"`.
- Dynamic type is respected; layouts tested at 1.3× and 2×.
- Reduced motion respected everywhere (see §6).

## 10. Implementation (this phase)

In `packages/tokens/src`:
- `mada.ts`: `madaPalettes` (light/dark, `MadaPaletteTokens` = the
  existing `PaletteTokens` plus `warm`, `warmSoft`, `onWarm`, `sage`),
  `madaColorKeys`, `madaTypeScale` (with a `family: 'display' | 'text'`),
  `motion`.
- The Quiet Heritage exports (`palettes`, `colorKeys`, `typeScale`) are
  unchanged, so the web is untouched.
- `tokens.spec.ts`: the same AA checks for Mada, plus soft fills, `onWarm`
  on `warm`, and category glyphs ≥ 3:1.

In `apps/mobile`:
- `theme/tokens.ts` reads the Mada exports; the `Palette` type gains `warm`,
  `warmSoft`, `onWarm`, `sage`; new type variants plus the legacy aliases;
  Mada elevation; MEDIA tinted with ink.
- Root layout loads Alexandria 500/700/800 next to Plex.
- Dependency: `@expo-google-fonts/alexandria` (fonts only, OTA-safe).

What this phase does **not** do: restyle primitives (Phase 4), change
screens (Phase 5), change the web, or touch icon/splash (native, M5).
After it, the app already shows the new colours and heading fonts through
the existing components. That's expected on the branch, and it's the
baseline for Phase 3's previews.

## 11. Ember: restaurants

A purpose-built dark look for the restaurant list and the restaurant page
(from 2026-12-16, founder), a category world ([ADR-058](../decisions/ADR-058.md)).
The concept comes from a food-app reference (glass panels, a warm glow, big
photos, a floating action bar); the content never does: no cart, price per
dish, offers, discounts, rating or popularity, and no stock photos. Every
fact is a `PublicPlace` field.

**Palette.** Ember is the app's own night: `consumerEmber`
(`packages/tokens/src/consumer.ts`) is `consumerPalettes.dark` unchanged
(ADR-057), so a move from home into restaurants stays in one family. Canvas,
surfaces, separator and ink are the near-black purple; the action colour is the
logo orange `#FA661C` with dark text `#1A0A12` (the call button, selected
tiles); `brandText` is `#FF8F57`; `closed` is ink3 (grey, never red). Pink and
violet appear only as small accents, and the logo gradient at most once per
screen.

**Glass.** `emberGlass` (`GLASS` in the app): `fill` a lavender rgba(236,226,255,.07),
`fillStrong` .12, a 1px `border`, an orange `borderActive`, `bar` (the surface
colour at 94%, for panels over photos and the floating action bar),
`glow`/`glowSoft` for the radial orange glows, `tileTop`/`tileBottom`
(`#FF7A2E` to `#FA661C`) for the selected tile and the primary button, and
canvas-alpha `scrim` stops (`#0D0816`) that end on the exact canvas colour. A
panel is one `<Glass>`: fill, edge and a faint top sheen (a linear gradient
through `experimental_backgroundImage`). Translucent views never get an
Android `elevation` (it draws a grey box).

**Why no blur.** Real blur needs a native module (`expo-blur`), which would
turn an over-the-air update into a store release. The glass look is carried by
fill, edge and sheen; the page backdrop uses `Image` `blurRadius` (built in).
Text that sits over a photo always sits on a canvas scrim or on `GLASS.bar`,
so AA holds whatever the photo is.

**Where it applies.** `EmberScreen` wraps the restaurant list
(`RestaurantsScreen`) and the restaurant page (`RestaurantProfile`), and the
place route's loading and error states when the page is opened from the list
(`?from=restaurant`). It is always dark: `ThemeProvider` takes a `theme` prop
that replaces the theme for a subtree, so the user's light/dark choice does
not change it. The primary action is one `BrandButton` per screen. Other categories have their own worlds (section 13).

**Rules inside Ember.** No colour literals or raw font sizes (the same tests
apply); logical `start`/`end` only; touch targets >= 44; animation through
`useMotion`; content never waits for an animation.

## 12. Consumer palette: from the logo (ADR-057)

The Consumer app no longer uses the Mada palette. `consumerPalettes`
(`packages/tokens/src/consumer.ts`, same keys as Mada, AA-tested in
`tokens.spec.ts`) comes from the measured logo; Business and Delivery keep
`madaPalettes` until their own palettes. `apps/mobile/src/theme/tokens.ts`
is the one place that switches.

| Role | Night | Day |
| :--- | :--- | :--- |
| canvas | `#0D0816` near-black purple | `#F7F4FC` cool violet-white |
| brand (action) | `#FA661C` orange, `onBrand` `#1A0A12` | same |
| brandText | `#FF8F57` | `#B03F00` |
| warm | `#F78E2E` gold | same |
| danger | `#FF6E86` crimson-rose, always with an icon and words | `#C4123F` |

- Pink `#E2448B` and violet `#AC49D5` are accents only (the active-tab dot,
  motifs, makeup's rose), never actions or body text. `ACCENT` exports them.
- The logo gradient (`LOGO_GRADIENT`) appears at most once per screen, on
  something meaningful (the home slogan's arch).
- Category tints (`colorKeys`) are unchanged. Text on a solid tint is
  `onSolidFor(fill)`: whichever of the light surface or the dark canvas
  contrasts better (>= 4.5:1, tested for every key in both schemes).
  `onBrand` is dark, so a white switch knob uses the `knob` token.

## 13. Worlds (ADR-058)

Each category opens a world: its own list layout, an optional place page,
and a motif on its home tile. A world decides **layout**, not data. Two
worlds that look like recolours of each other are a bug.

| World | Character | Layout |
| :--- | :--- | :--- |
| Restaurants | Ember: dark, amber, glass | photo grid, cuisine tiles (section 11) |
| Pharmacy | follows the scheme, teal, calm | the answer first: nearest open pharmacy, huge distance, wide call button; services as check blocks; text rows. At night "صيدلية فاتحة دلوقتي" and 24-hour places lead |
| Clinics / doctors | berry, light, generous | specialty grid as the hero, "بيكشفوا النهارده" time-led strip, clinics or doctors tab on one list. `/doctors` and `/category/clinic` are two entries |
| Cafe | brown and cream, relaxed | mood cards, full-width photo cards, a drawn noise meter, price band, sockets |
| Barbershop | violet, graphic | who (segmented), what (service chips), cards led by the wait and walk-in or booking; the barber-pole stripe is the one motif |
| Gym | always dark, a deeper night with the logo pink as its action colour (`consumerGym`, `GYM` theme) | poster type, flat square blocks, ladies-only block, activity grid, price slab and facility icons |
| Lab | cyan, precise | home visit or go there, a test request sheet with tick lines, rows led by "open until"; no prices or advice |
| Supermarket | blue, bright | a shelf of sections, delivery and open-now switches, distance-first rows |
| Makeup | rose (world accent from tokens) | swatch strip, product pills, large soft cards with artist and try-on badges |
| Generic | the category's own tint | headline from the name, filters from its definitions, photo cards or glyph rows |

**Rules.** The registry (`components/worlds/registry.ts`) picks a world by
slug, falls back to the clinics world for `supportsDoctors`, then to the
generic world. Only `filterable` fields filter (`filterDefinition`); option
lists come from the category definitions; an empty category says it is being
collected (`جاي قريب` on home, "لسه بنجمع ..." in its world); no ratings, no
invented data, no medicine sales. Panels in a world are `Glass` (`solid`
variant inside light worlds). Closed places read grey through their status,
not through opacity. Place pages use `ProfileShell` with the world's opening.
