# 06 — QA report (redesign, Phase 6)

Date: 2026-12-11. Branch: `feat/redesign-foundations`.

## What was checked

| Check | How | Result |
| :--- | :--- | :--- |
| Types | `tsc --noEmit` (mobile) | Clean |
| Tests | `pnpm --filter @hawaleak/mobile test` | 48 suites, all passing (366+ tests) |
| Guardrails | `noColorLiterals`, `noRawTypography`, AA contrast specs (`tokens.spec.ts`, `tokens.test.ts`) | Passing; new pairs (warm card, toast, toggle) tested |
| Code audit | Read-only sweep of `src/app` and `src/components` for RTL, accessibility, reduced motion, Dynamic Type, invented data | See below |
| Real RTL | Native iOS debug build (`expo run:ios`) on the simulator, forced RTL | Home, place page, map chrome and tab bar correct |
| Expo Go | Light/dark colour and type | Correct (Expo Go renders LTR, so it isn't used for layout) |

## Audit results

- **Invented data:** none in product screens. Sample values exist only in
  `app/dev-gallery.tsx`, which redirects outside `__DEV__`.
- **Reduced motion:** every Reanimated animation goes through
  `useReducedMotion` or `useMotion()`.
- **Labels and targets:** every icon-only control has a label; every
  interactive target reaches 44 pt (directly or with `hitSlop`).
- **RTL:** logical props throughout; directional icons follow
  `I18nManager.isRTL`.

## Fixed in this phase

1. Map list fallback had a large empty gap: React Native gives horizontal
   `ScrollView`s `flexGrow: 1`, so the filter bar took the free height.
2. Sheet, dialog and map card titles weren't announced as headings.
3. Chips and category tiles had fixed heights and could clip text at large
   Dynamic Type; they now grow (`minHeight`, two-line tile labels).
4. The typographic cover's large category word was truncated with an
   ellipsis on iOS; it is now laid out wide and cropped by the cover.
5. Owner "closed until…" sheet: back to one tap saves (founder decision).

## Known issues, not caused by the redesign

- **Map is blank on the iOS build:** Mapbox answers `403 Forbidden` for the
  app's tile requests, while the same token works for the style API. The
  token is most likely restricted (URLs/bundle IDs) in the Mapbox account.
  Needs a check in the Mapbox dashboard; no code change.
- **No distance on the place page:** `GET /places/:id` never returns
  `distanceKm` (only nearby/browse/search do). Showing it needs either
  lat/lng on the detail endpoint or a client-side distance helper — a
  behaviour change, deferred until after the beta.
- **Peach "GPS" dot on the area chip:** omitted, because the area store
  doesn't record whether the area came from GPS.

## Not covered yet

- **Haptics:** silent until the M5 store build (no-op wrapper by design).
- **Real card-to-page transition:** shipped as a fade. Reanimated 4.5.1 keeps
  shared element transitions behind a static feature flag that needs a
  native rebuild.
- **Hands-on checks:** VoiceOver order, 2× Dynamic Type and owner/staff
  screens behind login weren't walked through on a device. Do this in the
  5-person usability test on the new UI (plan, Sprint 6).
- **Android:** not run in this phase.

## Shipping

JS-only, so it ships over the air, but only after the branch is merged
(PR into `dev`, then `main`), so later OTAs from `main` keep it.
`expo-haptics` is a native module; the wrapper is a no-op on binaries
without it (ADR-048 addendum). `JS_BUILD` is raised in the shipping PR per
`docs/ai/release-policy.md`.
