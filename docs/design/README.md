# Design system — "Quiet Heritage"

> **Mobile app: superseded (2026-12-11).** The app moves to the **"Mada"**
> identity: see [`docs/redesign/02-design-system.md`](../redesign/02-design-system.md)
> and [ADR-048](../decisions/ADR-048.md). This page stays the reference for the
> web (landing, admin, `@hawaleak/ui`) until its own pass.

> **2026-12-16:** the three mobile apps each take their palette from their own
> logo, see [ADR-057](../decisions/ADR-057.md). This page stays the reference for
> the web.

> **Super admin (2026-12-16):** the admin (`apps/web/admin`) now uses the
> Hawaleak logo palette from [ADR-057](../decisions/ADR-057.md), exported as
> `adminPalettes` in `packages/tokens/src/admin.ts` and built to
> `@hawaleak/tokens/dist/admin.css` (same `--hk-*` variable names, so the
> classes are unchanged). Day (light) is the default; Night is the `.dark`
> class, set by the Day/Night button in the top bar and remembered in the
> browser. Orange fill with dark text is the action colour; pink and violet are
> small accents (the sign-in card stripe). Map pin colours come from
> `adminMap`. The landing site and `@hawaleak/ui` keep Quiet Heritage
> (`tokens.css`) until their own pass. A new admin page needs no colour work:
> use the token classes.

One visual identity for the app, the admin and the website. Calm, warm
neutrals carry the content. The brand red is kept for the one main action
on a screen. Colour is used for **status**, not decoration. Arabic and RTL
come first; English and LTR must work too.

This page is the reference. The values live in code:

| What | Where |
| :--- | :--- |
| Colour, space, radius, type (source of truth) | `packages/tokens/src/{palette,scale}.ts` |
| CSS variables + Tailwind preset (web) | `packages/tokens/dist/tokens.css`, `dist/tailwind-preset.js` (built by `pnpm --filter @hawaleak/tokens build`) |
| Web components | `packages/ui/src/components/*` (`@hawaleak/ui`) |
| Mobile theme + primitives | `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/components/ui/*` |

Change a value in `packages/tokens` only, never in an app. Run
`pnpm --filter @hawaleak/tokens test` afterwards. It checks WCAG AA for
every text colour over `canvas`, `surface` and `surface-2`, in both
schemes.

## Colour

Light is the default. Dark follows the device: `prefers-color-scheme` on
the web, or the system setting or Profile choice in the app.

| Token (web class) | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `canvas` (`bg-canvas`) | `#FAF8F5` | `#0F0E0D` | Page background |
| `surface` | `#FFFFFF` | `#1A1917` | Cards, tables, sheets |
| `surface-2` / `surface-3` | `#F3EFE9` / `#EAE4DB` | `#242220` / `#2E2B28` | Hover, pressed, inner panels |
| `separator` | `#E7E2DA` | `#2F2C29` | Borders and dividers |
| `ink` / `ink-2` / `ink-3` | `#1C1917` / `#57534E` / `#6F6862` | `#F5F3F0` / `#B8B2AA` / `#958E86` | Text: primary / secondary / hints |
| `brand` | `#A3202A` | `#B3262F` | Primary button fills, with `on-brand` text |
| `brand-text` | `#A3202A` | `#E8666D` | Red text and icons on canvas or surface, focus ring |
| `brand-soft` | `#F8E9E9` | `#3A1A1C` | Selected nav item, brand badge |
| `open` (+ `-soft`) | `#13753A` | `#4ADE80` | Open now, success |
| `closing-soon` (+ `-soft`) | `#A84D08` | `#FBBF24` | Closing soon, warnings |
| `closed` | `#6F6862` | `#958E86` | Closed. **Grey, never red.** |
| `danger` (+ `-soft`) | `#B42318` | `#F87171` | Errors and destructive actions only |
| `info` (+ `-soft`) | `#1D4ED8` | `#7AA2F7` | Neutral information |

**Place types** each have one tint, the same in the app and on the web
(`cat-*` classes, `CATEGORY_COLOR` on mobile):

| Type | Tint | Icon (lucide / Ionicons) |
| :--- | :--- | :--- |
| Pharmacy | teal | Pill / `medkit` |
| Clinic | indigo | Stethoscope / `medical` |
| Restaurant | orange | UtensilsCrossed / `restaurant` |
| Café | brown | Coffee / `cafe` |
| Barbershop | violet | Scissors / `cut` |
| Gym | olive | Dumbbell / `barbell` |

The icon sits on the soft tint (`bg-cat-teal-soft text-cat-teal`).
`cat-*` foregrounds are icon colours (3:1), not text colours: orange and
olive miss 4.5:1 on their own tint. A label on a tint (the place-type
badge) is `text-ink`; only the glyph takes the `cat-*` colour.
Types never use emoji.

## Type

IBM Plex Sans Arabic, weights 400/500/600/700. On the web it loads via
`next/font/google` as `--font-plex`. On mobile each weight is its own
family (`FONT.*`), so never set `fontWeight`.

| Variant | Size / line | Weight | Typical use |
| :--- | :--- | :--- | :--- |
| largeTitle | 30 / 42 | 700 | Screen titles (app) |
| title1 | 22 / 32 | 700 | Section titles |
| title2 | 18 / 28 | 600 | Card titles |
| headline | 16 / 24 | 600 | List item names |
| body | 16 / 26 | 400 | Reading text |
| callout | 15 / 24 | 400 | Secondary text, table cells (web) |
| label | 14 / 20 | 500 | Field labels, buttons |
| caption | 13 / 20 | 400 | Hints, dates |
| micro | 12 / 16 | 500 | Badges |

Arabic needs generous line height; keep body text at 1.6 or more. Digits,
phones, times and emails stay left-to-right inside Arabic: use `dir="ltr"`
or the website's `.ltr-nums`.

## Space, radius, elevation

- **Space:** a 4-point scale (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64`).
- **Radius:** `xs 6 · sm 10 · md 14 · lg 20 · xl 24 · pill`. Buttons,
  chips and badges are pills. Inputs use `sm`, icon tiles `sm` or `md`,
  and cards and tables `lg`.
- **Elevation:** surfaces are opaque. Depth comes from shadow, never
  translucency or blur.
  - Web: `shadow-raised` for primary buttons and floating bars,
    `shadow-overlay` for dialogs and menus.
  - Mobile: `theme.elevation.card | raised | overlay`.
- **Layout widths (web):** reading 720px, grid 1120px.

## Components

**Web (`@hawaleak/ui`)**
- Actions: Button (`primary`, `secondary`, `plain`, `destructive`,
  `link`; with a `loading` state; `asChild` for links).
- Forms: Input / Textarea (`ltr` prop), Field (label, helper and error,
  with ids and aria wired up), Select, Checkbox, Switch.
- Structure: Card, PageHeader, Tabs, Table (sortable heads), Pagination,
  Separator, Skeleton.
- Status: Badge (tones `neutral`, `brand`, `success`, `warning`,
  `danger`, `info`, `outline`), StatusPill (open / closing soon /
  closed), EmptyState.
- Overlays and feedback: Dialog, ConfirmDialog, DropdownMenu,
  ToastProvider / `useToast`.
- Shell: AppShell (sidebar, a rail that collapses and remembers it, and
  a drawer below `lg`).

The package ships no copy of its own: every string comes in through
props or `labels`. Components with hooks, Radix or context (Button
included, because of Radix Slot) are `"use client"`. Server pages may
import them, but not plain constants from a `"use client"` file.

**Mobile (`apps/mobile/src/components/ui`):** Surface, AppText,
IconButton, Chip, SearchField, ListRow, CategoryIcon, StatusPill and the
list states (`components/states/ListStates.tsx`). See
[`docs/ai/architecture.md`](../ai/architecture.md#mobile-appsmobile).

## Patterns

- **One primary action per screen or section.** Everything else is
  `secondary` or `plain`. A table of 15 rows does not get 15 red buttons.
- **Destructive actions** use the `destructive` button (soft red fill with
  `danger` text, as on mobile; white on dark-scheme `danger` fails AA) and always confirm
  through ConfirmDialog (`useConfirm` in the admin), never
  `window.confirm`. Name the thing being deleted.
- **Feedback:** a toast after saving or verifying. Use an inline
  `role="alert"` message for an error the user must fix. A whole-section
  failure gets an error card with Retry.
- **Empty, loading and error states** on every list. Empty states
  describe the next step. **Never invented data:** a feature that isn't
  built says "قريباً / Coming soon" and shows no numbers.
- **Status is text plus colour plus shape**, never colour alone: the dot
  is hollow when closed, and badges carry words.
- **RTL:** only logical properties (`ms-`, `pe-`, `start-`). Directional
  icons flip: `ltr:rotate-180` on web, the forced RTL on mobile. "Back"
  points right in Arabic.
- **Accessibility:**
  - Targets are at least 44px (`min-h-11`).
  - The focus ring is a 2px `brand-text` outline.
  - Every input has a label linked to it.
  - Icon-only buttons have an `aria-label`.
  - Reduced motion is respected.
  - Text meets AA in both schemes (enforced by the tokens spec).

## Do and don't

| Do | Don't |
| :--- | :--- |
| `bg-surface text-ink-2 border-separator` | Raw palette classes (`emerald-500`, `rose-400`), hex literals, or the removed shadcn aliases (`bg-primary`, `text-muted-foreground`) |
| `closed` grey for a closed place | Red for "closed": red means error |
| lucide icons on a `cat-*` tint | Emoji as icons or section markers |
| Solid surfaces with elevation | Blur, glass, or platform-only effects (Android ripple, iOS materials) |
| Strings from `messages/{ar,en}.json` passed into components | Copy hard-coded inside `@hawaleak/ui` or a screen |
| `dir="ltr"` on phones, times and emails | Letting digits reorder inside Arabic text |
| `ConfirmDialog` with the item's name | `window.confirm("Are you sure?")` |
| "Coming soon" with no numbers | Placeholder figures that look real |
| One `h1` per page (PageHeader); Card and EmptyState titles are `h2` | Skipping heading levels |

## Web setup checklist

For a new Next.js app that uses the system:

1. Depend on `@hawaleak/tokens` and `@hawaleak/ui` (`workspace:*`).
2. `tailwind.config.ts`: `presets: [{ ...uiPreset, content: [] }]`, and
   add `../../../packages/ui/src/**/*.{ts,tsx}` to `content`. The landing
   site uses the tokens preset directly.
3. `globals.css`: `@import "@hawaleak/tokens/dist/tokens.css";` then
   `@import "@hawaleak/ui/src/globals.css";`, then the Tailwind
   directives.
4. Load Plex with `next/font/google` as `--font-plex` on `<html>`. Set
   `dir` from the locale.
5. Dockerfile: copy `packages/tokens/package.json` and run
   `pnpm --filter @hawaleak/tokens build` before building the app.
   Without this the image fails with "Cannot find module
   …/tailwind-preset.js".
