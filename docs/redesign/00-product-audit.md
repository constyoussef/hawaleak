# 00 — Product audit (redesign, Phase 0)

Status: **Draft for review** (2026-12-11). Read-only audit. No application
code was changed. Scope is the mobile app (`apps/mobile`). The web apps are
covered only where they share the design system with it.

Sources: the code itself (paths below), [`docs/design/README.md`](../design/README.md),
[`docs/product/ux-flow.md`](../product/ux-flow.md),
[`docs/product/plan-3-months-faqous.md`](../product/plan-3-months-faqous.md),
[`docs/product/features.md`](../product/features.md), and the ADRs. Where
docs and code disagree, the code wins and the gap is noted.

---

## 1. What the product is today

Hawaleak (حواليك, "around you") is a **local search app for one Egyptian
town, Faqous**, in a closed pilot. It answers "محتاج إيه؟" ("What do you
need?"): find a pharmacy, doctor or restaurant that is **open now**, then
**call, WhatsApp or get directions**. The data is collected in the field by
staff and kept current by **place owners**.

One Expo app runs three modes:

| Mode | Who | Entry |
| :--- | :--- | :--- |
| Consumer | anyone, no account | default |
| Owner (مكاني) | place owners and claimants | حسابي → أنا صاحب مكان |
| Staff (إضافة سريعة) | field data-entry team | حسابي → دخول فريق العمل |

Product guardrails that shape any design:
- **Never show invented data.** A feature that isn't built says "قريباً"
  and shows no numbers.
- No delivery or ordering. "Order" means call, WhatsApp or a link out.
- Users span all ages and levels of phone comfort. The agreed UX contract
  ([`ux-flow.md`](../product/ux-flow.md)) is **"a calm hub, one pattern
  everywhere, every core job in ≤ 3 taps"**.

## 2. Architecture (what the redesign touches)

| Layer | Where | Notes |
| :--- | :--- | :--- |
| App | `apps/mobile` | Expo SDK 57, RN 0.86, React 19.2, expo-router, `src/` layout |
| State | zustand (persisted to AsyncStorage / SecureStore), TanStack Query 5 | |
| Tokens (source of truth) | `packages/tokens/src/{palette,scale}.ts` | **Shared with `apps/web/landing`, `apps/web/admin` and `packages/ui`** |
| Mobile theme | `apps/mobile/src/theme/{tokens,ThemeProvider,useThemedStyles}.ts` | Light/dark/system; `makeStyles(t)` + `useThemedStyles` pattern |
| UI kit | `apps/mobile/src/components/ui/*` (21 primitives) | Exported from `index.ts` |
| Icons | `@expo/vector-icons` Ionicons | ~31 files |
| Fonts | IBM Plex Sans Arabic 400–700 (`@expo-google-fonts`) | One family per weight; `fontWeight` is never set |
| Map | `@rnmapbox/maps` 10, `light-v11` / `dark-v11` | Falls back to a list without a token or native module |
| Motion | Reanimated 4.5 (only Sheet, Toast, Skeleton) | All three honour `useReducedMotion` |
| Video | expo-video (reels only) | |

**Guardrails already enforced by tests** (useful for a redesign):
- `components/ui/__tests__/noColorLiterals.test.ts`: no hex/rgb/hsl in
  `src/components` or `src/app`. Today there are **zero** colour literals and
  **zero** raw `fontSize` outside `src/theme`.
- `noRawTypography.test.ts`: only `components/ui/Text.tsx` may import RN `Text`.
- `packages/tokens/src/tokens.spec.ts`: every text colour reaches **WCAG AA
  (4.5:1)** on canvas, surface and surface-2, in both schemes.

So the redesign can change the whole look by changing tokens plus primitives,
and screens follow. That is the main reason the redesign is feasible without
rewriting screens.

**Shipping constraint** ([`docs/implementation/roadmap.md`](../implementation/roadmap.md)):
JS-only changes ship by OTA. Native changes wait for the single native build
in M5. Fonts, colours, layouts and Mapbox style URLs are OTA-safe. **The app
icon, splash and adaptive icon are native**, so they can't change until that build.

## 3. Navigation map

```
Root Stack (_layout.tsx)  ── UpdateRequiredScreen overlays everything on API 426
├── (tabs)  custom TabBar: الرئيسية · الخريطة · المحفوظات · حسابي
│   ├── index     Home ──► /search, /category/[slug], /doctors, /areas, /place/[id]
│   ├── map       Map  ──► /search, /place/[id]
│   ├── saved     Saved ─► /place/[id], /search
│   └── profile   حسابي ─► /owner/*, /login, /staff/*, /dev-gallery (dev)
├── search                 (no header, autofocus)
├── category/[type]        (stack header)
├── place/[id]             (no header, full-bleed cover)
├── doctors/index → doctors/list → doctor/[id] → place/[id]
├── areas
├── reels                  (forced dark; no in-app link reaches it)
├── login                  (modal; staff only)
├── owner/*   (_layout redirects to /owner/start unless canClaim)
└── staff/*   (_layout redirects to /login unless staff)
```

## 4. Screen inventory (33 routes + the update overlay)

### Consumer (14 + overlay)

| Route | Purpose | Key content | States present |
| :--- | :--- | :--- | :--- |
| `(tabs)/index` Home | The hub | Wordmark "حواليك", area chip → `/areas`, largeTitle "محتاج إيه؟", search pill, category tiles (+ doctors tile), **one** time-aware card (DoctorsTodayCard 06–18 Cairo / NightPharmacyCard), "فاتح دلوقتي قريب منك" (5, then "الكل") | Skeletons, error+retry, empty, NoAreaPanel |
| `(tabs)/map` | Nearby on a map | Mapbox, clustered category-tinted pins (grey when closed), selected pin with brand ring, filter bar (open-now toggle + one category), search pill, recenter, MapPlaceCard (call, save, directions, details, close) | List fallback, empty with "شيل الفلاتر" |
| `(tabs)/saved` | Saved places | PlaceCards with remove | Skeleton, error, empty → search |
| `(tabs)/profile` حسابي | Settings + mode entry | AppearancePicker (system/light/dark), OwnerEntry, StaffEntry, dev block | — |
| `search` | Find by need | Autofocus field, 300 ms debounce, idle = category tiles; chips فاتح دلوقتي / بيوصّل; grouped results: دكاترة (5 + "كل النتايج"), أماكن, أماكن بتقدّمها (offering match) | Skeleton, error, empty with clear-filters / clear-query |
| `category/[type]` | One type's list | Plural title + count; chips: فاتح دلوقتي (on by default), 24 ساعة (pharmacy), بيوصّل, attribute chips; infinite list | Skeleton, error, unknown slug, no matches, "turn on location" note |
| `place/[id]` | Place profile | 200 px cover or category icon, back + save, category + name, StatusBlock (open/closing/closed + distance), hours (today/tomorrow, expand to week), services/attributes, offerings, menu (image modal or link), doctors (clinics), address → directions, ClaimThisPlace, "آخر تحديث"; **sticky action bar** اتصل · واتساب · الاتجاهات | Skeleton, error, not found |
| `doctors/index` | Doctor entry | "كل الدكاترة" + specialty tile grid | — |
| `doctors/list` | Doctors | بيكشف النهارده chip (default on before 18:00), DoctorCards, infinite | Skeleton, error, empty |
| `doctor/[id]` | Doctor profile | Avatar, name, title·specialty, one section per practice (TodayLine, fee, booking-by-phone, weekly hours, link to clinic); sticky bar if one practice | Skeleton, error, not found, "no clinic" |
| `areas` | Pick area | Area list (count, distance, check); not-live areas dimmed | Skeleton, error, empty |
| `reels` | Video feed | Vertical paging, like/save/share/map, "اذهب الآن" | **Built but unreachable** (agreed in ux-flow: left the tab bar; code kept) |
| `login` | Staff sign-in | Email + password | Error banner |
| `dev-gallery` | Primitive gallery | Every UI primitive in every state | `__DEV__` only |
| (overlay) UpdateRequiredScreen | Forced update | — | — |

### Owner (15)

| Route | Purpose |
| :--- | :--- |
| `owner/start` | Claim-card code (ABCD-2345) + phone + password, or sign in |
| `owner/account` | Phone + password sign-up/sign-in (no SMS code; decided 2026-12-10) |
| `owner/index` مكاني | Owned places, TransferCards, "add place by card"; one place auto-opens |
| `owner/[id]` | Big open/closed toggle → Sheet with "until" presets; override banner; rows to hours, contacts, photos, details, doctors |
| `owner/[id]/hours` | Weekly editor + exceptions sheet; multi-session hours locked |
| `owner/[id]/contact` | Business phone + WhatsApp |
| `owner/[id]/photos` | Cover, menu photo (restaurants) |
| `owner/[id]/details` | Offerings text + delivery switch |
| `owner/[id]/doctors` | Read-only list of the clinic's doctors |
| `owner/[id]/doctor` | One doctor's fee, booking, hours at this clinic |
| `owner/requests` طلباتي | Claims + drafts with status, answer / resubmit / re-claim / withdraw |
| `owner/claim/[placeId]` | Checklist → EvidenceStep (camera-only photo, GPS, note) |
| `owner/add-business` | Category, names, phone, GPS → duplicate check → evidence |
| `owner/submit/[businessId]` | Evidence for a draft |
| `owner/answer/[id]` | Answer the reviewer's question |

Gated by the `onlineClaims` flag from `GET /health` (claim, add-business,
requests rows).

### Staff (4)

| Route | Purpose |
| :--- | :--- |
| `staff/add` إضافة سريعة | One-screen QuickAddForm: type tiles, GPS (30 m warning), nearby-duplicate banner (~50 m), storefront photo, names, phones, hours, delivery, attributes, menu, offerings; draft persisted |
| `staff/recent` إضافاتي | Last 7 days' entries → edit |
| `staff/edit/[id]` | Same form, prefilled; clinics show doctors |
| `staff/doctor` | Add/edit a doctor at a clinic; remove with confirm |

## 5. Feature inventory: built vs not

| Feature | Status in code | Design implication |
| :--- | :--- | :--- |
| Open-now status (server-computed, Cairo time) | **Built** (`openStatus`, StatusPill, open/closing-soon/closed) | Core UI signal; must stay text + colour + shape |
| Category browse with chips, attribute filters | **Built** | |
| Search (names, categories, offerings, districts), grouped | **Built** | |
| Search **history / suggestions / autocomplete** | **Not built** | Can't be shown as working |
| Doctors (specialties, today line, fee, practices) | **Built** | |
| Map: clusters, category pins, filter, floating card | **Built** | |
| Save | **Built, device-local** (AsyncStorage), server keeps counts | No sync, no account |
| **Collections** of saved places | **Not built** | The brief's "collections" would be new functionality |
| Like | Built in reels only | |
| Share | Reels only | |
| Reels | Built, unreachable | Keep code; no entry point by agreement |
| Areas (GPS picks the area, manual picker) | **Built** | |
| Appearance (system/light/dark) | **Built** | |
| Owner mode, claims, transfers, add business | **Built** (P2.x) | |
| Staff field tool | **Built** | |
| **English / LTR in the app** | **Not built** | See §7.1 |
| Reviews, ratings UI, Ask around, Compare, medicine availability, crowd reports, loyalty | **Not built**, out of this plan | Must not appear as features |
| Analytics | Planned (Sprint 6) | No "views/calls" numbers for owners yet |

Data available for visuals (`PublicPlace`, `packages/types/src/place.ts`):
`coverImage`, `images[]`, `videoUrl`, `nameAr/name`, category with icon and
colour key, `district`, `distanceKm`, `openStatus` (`closesAt`/`opensAt`),
`hours`, `offerings`, `cuisineType`, `menuUrl`, `hasDelivery`,
`isOpen24Hours`, `phone`, `whatsapp`, `updatedAt`. `rating`, `crowdStatus`
and `likeCount` exist on the type, but there's nothing real behind them in
the pilot. They must not be shown.

**Photography reality:** covers are **storefront photos taken by staff in
the field** (`captureStorefront`) or by owners. Quality varies, and many
places have none. An editorial look **can't depend on beautiful
photography**. It has to look finished with zero photos and still respect
the real photos it does have.

## 6. Component inventory

| Group | Components | Verdict |
| :--- | :--- | :--- |
| Primitives (`ui/`) | Text/AppText, Button (primary/secondary/plain/destructive; md/lg; loading), IconButton (default/media), Chip, SearchField (pressable or input), ListRow + ListSection, Surface (card/raised/sunken), Sheet, Toast, Skeleton/SkeletonRow, StatusPill, Banner (info/offline/warning), EmptyState, ErrorState, ConfirmDialog, Toggle, TextField, SegmentedControl, Thumbnail, CategoryIcon, SectionHeader, usePress | **Keep APIs, restyle.** Clean, token-driven, test-covered |
| Places | PlaceCard (list/compact), CategoryTiles, ContextCard, NightPharmacyCard, GroupedItem | **Redesign** (these carry the look) |
| Map | PlacesMap, MapHeader, MapFilterBar, MapPlaceCard, mapFeatures | **Redesign overlays and pins; keep logic** |
| Doctors | DoctorCard, DoctorsTodayCard, PlaceDoctors, TodayLine | Redesign visuals |
| Navigation | TabBar (custom), AppHeader, ScreenTitle | Redesign |
| Layout | ScreenSafeArea, FormScreen, BottomOverlay, MediaStatusBar, UpdateRequiredScreen | Keep; restyle |
| Forms | ChoiceTiles, OptionSelect, PhotoSlot, SwitchRow, HoursEditor, TimeSelect, AttributeInputs, QuickAddForm, DateSelect, EvidenceStep | **Restyle only.** Task-tool screens; usability over expression |
| Owner | ClaimThisPlace, TransferCards | Restyle |
| Reels | 5 components | Restyle lightly (unreachable) |
| States | ListStates | Keep |

Missing for the brief: wordmark component, map marker set (as components),
location indicator, date/number formatting for display numerals, a motion
token set, a press-feedback standard beyond `usePress`.

## 7. Constraints that conflict with the brief

These need a decision before Phase 2. Each is a documented rule or contract
that `docs/ai/context.md` says must not be changed silently.

### 7.1 The app is Arabic-only
- `_layout.tsx:23-26` forces RTL; `app.config.ts` declares `ar` only.
- **~1,250 hard-coded Arabic string literals in 91 files.** No i18n
  library, no `messages/` for mobile (web apps have `en.json`/`ar.json`).
- The brief's "LTR / English / Manrope / mixed text" is therefore **new
  functionality**: an i18n layer, a language setting, English copy for every
  string, a runtime direction switch (RN needs a reload to flip
  `I18nManager`), and an English typeface.

### 7.2 The design tokens are shared with the web
`@hawaleak/tokens` drives the mobile theme **and** the landing site, the
admin panel and `@hawaleak/ui`. A new brand palette or typeface in that
package restyles all three. A mobile-only rebrand would mean either a
second palette in the package (two identities) or a mobile override layer,
which breaks "change a value in `packages/tokens` only".

### 7.3 The agreed UX contract limits "editorial"
[`ux-flow.md`](../product/ux-flow.md) (Agreed, Oct 2026) says: Home =
search + big category tiles + **one** contextual card + open-now; **"no
reels, no trending carousel, no bento in the pilot"**; "never a stack of
banners"; one card pattern for every type; actions in the thumb zone;
clarity beats minimalism, for users of all ages. Curated collections,
editorial stories and photo-led feeds would reverse agreed decisions and
would need content that doesn't exist (risking invented data).

### 7.4 The current design system has explicit rules
[`docs/design/README.md`](../design/README.md) ("Quiet Heritage"): brand
colour only for the one primary action; colour for status, not decoration;
**no blur, glass or translucency** (Liquid Glass was removed on Oct 30 by
the founder's decision); Plex Sans Arabic; closed = grey, never red. A new
identity supersedes this document, which is fine, but it should be done
explicitly.

### 7.5 Timing against the pilot plan
Today is in Sprint 5 (owner mode, to Dec 16). Sprint 6 (Dec 17–30) is
"design pass + **closed beta**", and the 5-person usability test results
aren't in yet. A radical redesign isn't in the plan, and the plan says
anything outside it needs explicit approval. It would also land on top of the
beta, so beta feedback would mix old and new UI.

## 8. Current visual problems

The current UI is clean, consistent and accessible. Its problem is
character, not quality.

1. **No identity.** Warm-grey neutrals with one deep red (`#A3202A`) used
   sparingly reads as "well-made template". Nothing about it says "around
   you". The wordmark is plain `title1` text in brand red.
2. **The brand is split.** The app icon is a glowing pink-orange gradient
   pin on navy, the splash background is `#181A2C`, and the UI is red on
   warm white. Three unrelated identities.
3. **Flat hierarchy on Home.** Wordmark, a 30 pt question, the search pill,
   a 4-column grid of identical 48 px icon tiles, a card, then a list: every
   block has the same weight and rhythm. The search box, which ux-flow calls
   "the hero", doesn't look like one.
4. **Uniform rounded rectangles.** Surface + radius 14–20 + shadow on
   everything (tiles, context card, list sections, sheets), so nothing leads.
5. **Typography does no work.** One family, a narrow scale (12–30), no
   display size, no numeral style. Distances, times and fees, which are the
   answers people come for, are set like body text.
6. **The map is stock Mapbox** (`light-v11`/`dark-v11`). It visually
   competes with the pins, and the category tints don't harmonise with it.
7. **Category tints come from different families** (teal, indigo, orange,
   brown, violet, olive, cyan, blue) at 12–16% alpha. They're legible but
   don't feel like one palette.
8. **Place profile without a photo** falls back to a 200 px block with a
   category icon, which reads like an error state.
9. **Owner and staff tools** inherit the consumer look but are task tools.
   They need clarity, bigger targets and fewer surfaces, not more brand.
10. **Motion is almost absent.** It's limited to sheet slide, toast and
    skeleton pulse. There's no feedback on save, chip select or pin select.

## 9. UX friction found in code

- Map has no search of its own (the pill leaves the map for `/search`), and
  the category filter is single-choice.
- Search idle state is only category tiles. There are no recents (not built; a
  device-local history would be a small, honest addition, but it's new behaviour).
- Saved has no grouping, sorting or "open now" indicator at a glance beyond
  the card's status.
- Place profile: no share. Like/save asymmetry with reels.
- Doctor profile sticky bar appears only when the doctor has one practice.
- Home's "الكل" expands inline rather than opening the open-now list.
- `docs/product/features.md` is stale (lists open-now, call/WhatsApp as
  "Planned"; both are built). Not a UI problem, but a risk for anyone
  scoping from it.

## 10. What must not change

- Every route, param and redirect listed above; the 4-tab structure (agreed).
- Data flow: hooks, query keys, API calls, optimistic save, persisted stores
  (`hawaleak-saved`, `hawaleak-area`, `hawaleak-theme`, quick-add draft).
- Auth and role gates; SecureStore sessions; the `onlineClaims` flag.
- Location permission flow (`useUserLocation`, `useArea`).
- Mapbox fallback-to-list behaviour; clustering logic.
- Status semantics: open (green), closing soon (amber), closed (**grey**,
  hollow dot), with words.
- Test guardrails: no colour literals, no raw typography, AA tokens spec.
- The reduced-motion handling already in Sheet, Toast and Skeleton.

## 11. Risk assessment

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Rebrand of shared tokens breaks web landing/admin look | High if done in place | Medium | Decide scope first (§7.2). Phase the web separately or scope the new palette per app |
| "Editorial" pushes against ux-flow and confuses low-literacy users | Medium | High | Editorial in **typography, composition and rhythm**, not in content volume. Re-run the 5-person test on new Home |
| Showing collections, ratings or history that don't exist | Medium | High (guardrail) | Only design what's built; mark new behaviour as separate, approved scope |
| English/LTR work balloons the redesign | High | High | Treat i18n as its own track, or design LTR "ready" but ship Arabic first |
| Native-only assets (icon, splash) can't ship until M5 | Certain | Low | Ship in-app identity by OTA; queue icon/splash for the native build |
| Redesign lands during the closed beta | Medium | Medium | Agree timing: before beta (fast, risky) or after Week 13 review |
| New fonts increase bundle and first paint | Low | Low | 2 families × ≤3 weights; load in the existing `useFonts` gate |
| Custom Mapbox style needs a Mapbox Studio account and style URL | Low | Low | Style URL per scheme in `lib/mapbox.ts`; keep v11 fallbacks |
| Contrast regressions | Low | Medium | `tokens.spec.ts` already enforces AA; extend it to soft fills and markers |
