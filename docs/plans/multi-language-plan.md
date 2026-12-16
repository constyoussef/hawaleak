# Multi-language plan: Arabic and English in every Hawaleak app (extensible)

- **Status:** Approved by the founder (2026-12-16). P0 and P1 code are implemented (PR feat/i18n-p0; spikes recorded in that PR). P2 native startup/locale code and the shared `@hawaleak/i18n/expo-rtl-plugin` are prepared on branch and waiting for the next native build per app. Decision record: [ADR-061](../decisions/ADR-061.md).
- **Author's note:** every number below was measured on `origin/dev` at 440ca74 (2026-12-16) with the commands described in "How the counts were made". Where a claim needs a device or a spike to confirm, it says so.

## 1. Goal and non-goals

Goal: a user of any Hawaleak app can use it in Arabic (default) or English, switch in the app, and get correct direction, digits, plurals, dates and fonts. Adding a third language later is a catalogue file, not a refactor.

Non-goals: translating user-written content (place names, reviews, free-text attributes); machine translation; localising the SEO website slugs beyond what [ADR-025](../decisions/ADR-025.md) already decides; any app code change in this PR.

## 2. Current state, per app

| App | How strings are written today | RTL | Fonts | Digits and dates | Rough size |
| :-- | :-- | :-- | :-- | :-- | :-- |
| `apps/mobile` (consumer, SDK 57, expo-router) | Arabic literals inline in screens and `src/lib/*.ts` helpers (`lib/format.ts`, `lib/ownerClaims.ts`, `lib/saveError.ts`, ...). `lib/format.ts` says "mobile i18n is not set up yet". No `src/i18n` on `dev` yet (the account screen work adds `src/i18n/account.ts`). Colloquial Egyptian Arabic. | Forced on: native startup (`ios/Hawaleak/AppDelegate.swift:25-26`, `android/.../MainApplication.kt:40-41`) and a JS fallback (`src/app/_layout.tsx:31-34`); `extra.supportsRTL`; iOS `CFBundleLocalizations: ['ar']` (`app.config.ts`). | Alexandria 500/700/800 (display) + IBM Plex Sans Arabic 400-700 (body), `src/theme/tokens.ts` `FONT` | Western digits by decision ([ADR-048](../decisions/ADR-048.md) #6). Cairo time through `Intl.DateTimeFormat('en-US', { timeZone })` plus hand-built Arabic weekday and AM/PM ("ص"/"م"). Hand-rolled Arabic plurals in `lib/plurals.ts`. | 156 source files, 1278 lines with Arabic (160 of them are the mirrored `lib/builtinCategories.ts` data); 57 test files assert Arabic |
| `apps/mobile-business` | Inline literals; per-feature `src/lib/{team,shopFront,profile}.ts` hold most copy | Same pattern, JS fallback only (`src/app/_layout.tsx:25-28`); no `ios/` or `android/` committed, so native config comes from `app.config.ts` and a first native build (ADR-060 step C) | Same two families | Own helpers | 40 files, 316 lines; 6 test files |
| `apps/mobile-delivery` | One file: `src/lib/strings.ts` (`STR`, 120 Arabic lines, some values are functions with arguments). The most i18n-ready of the three | Same JS fallback (`_layout.tsx:26-29`); `RouteLine` and `SlideToConfirm` branch on `I18nManager.isRTL` | Same | `lib/format.ts` has its own `MONTHS` array and Western digits | 8 files, 129 lines; 4 test files |
| `apps/web/admin` (Next 16, staff only) | `next-intl` 3.26, `src/messages/{ar,en}.json`, 1596 keys each, zero key drift. Used in 88 files | `dir` from locale | `next/font` Plex | `Intl` with `ar-EG` / `en-GB`: **`ar-EG` renders Arabic-Indic digits** by default, unlike mobile. `packages/utils/src/format-date.ts` uses `ar-SA` (Hijri-leaning default calendar in some engines) | Residual hardcoded Arabic: `lib/plans/plans-status.ts` (170 lines, a hand-kept snapshot), `lib/validations/options.ts` (64), a few components. 3 test files assert Arabic |
| `apps/web/landing` | `next-intl`, `messages/{ar,en}.json`, 153 keys each, no drift. Middleware matcher `/(ar\|en)/...` (default `localePrefix`, so `/ar/...` likely exists; [ADR-025](../decisions/ADR-025.md) says Arabic at the root. Verify, do not assume) | `dir` on `<html>` | `next/font` Plex | n/a | 5 stray Arabic lines in code (`SiteShell.tsx`, `global-error.tsx`, layout) |
| `apps/api` (NestJS) | No localisation at all. No `Accept-Language` anywhere. Exceptions carry **English** `message`, 13 places also send a stable `code`. `ValidationPipe` default English messages. No push, SMS or e-mail sending exists on `dev` yet | n/a | n/a | Cairo-time logic server-side (`places/hours`) | 59 Arabic lines, all search synonyms and legacy attribute data (not UI copy); 35 spec files assert Arabic search behaviour |
| `packages/*` | `types` (2 lines: enum labels in `place.ts`, `doctor.ts`), `utils` (31 lines: `floors.ts` floor labels, `place-label.ts`), `ui` (2 lines in `field.tsx`, `pagination.tsx`), `tokens` (2, comments). `api-client` and `auth-core`: none | | | | Small. `floors.ts` is the one shared place that builds Arabic display text |

Evidence that matters most for design:

1. **No i18n library, no `expo-localization`, no `Accept-Language`** in any mobile app or package (grep over `package.json` and `src`).
2. **Direction safety is already good.** Over the three apps, 236 (consumer) + 23 + 14 style lines use logical or symmetric properties; physical `left/right/marginLeft/paddingRight/textAlign: 'left'` appears in only about 5 (consumer), 12 (business) and 0 (delivery) lines. Directional icons are handled per call site with `I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'` (24 chevron or arrow sites in the consumer app, 20 `isRTL` reads, 20 `ltr`/`writingDirection` helper uses). So the layout was built "direction-safe" as ADR-048 says; the work is an audit and a guard, not a rewrite.
3. **The database is already bilingual where it matters for navigation.** `Area.nameAr/nameEn`, `Category.nameAr/nameEn/pluralAr/pluralEn`, `AttributeDefinition.labelAr/labelEn` and the option labels inside `options` JSON all exist (`apps/api/prisma/schema/{area,category}.prisma`) and are in the API types and the mobile `builtinCategories.ts` mirror. The apps simply never use the English half. Place content is not bilingual (`Place.name` + `nameAr`, `address` + `addressAr`, `Building.name` + `nameAr`, `Business.name` + `nameAr`, `district` free text).
4. **Both bundled fonts already contain Latin.** Verified by reading the `cmap` of the shipped TTFs: `Alexandria_500Medium`, `Alexandria_800ExtraBold` and `IBMPlexSansArabic_400Regular` each have all 52 Latin letters, digits 0-9, accented Latin and the Arabic-Indic digits (checked with a small script, `node_modules/.pnpm/@expo-google-fonts+*`).
5. **Native code pins RTL on.** `AppDelegate.swift` and `MainApplication.kt` call `forceRTL(true)` on every start. Changing direction at runtime therefore needs a native change in the consumer app (see section 6), and `ios/` and `android/` are committed, so that is a new native build, not OTA ([release-policy](../ai/release-policy.md) "When a native rebuild is required").

## 3. Recommended approach

### 3.1 Expo apps: a small typed in-house module in a new `packages/i18n`

Alternatives compared (weights are for a one-person team shipping OTA to three apps):

| Criterion | **In-house typed module** (recommended) | `i18next` + `react-i18next` + `expo-localization` | `lingui` |
| :-- | :-- | :-- | :-- |
| Type-safe keys | Native: Arabic catalogue is an `as const` object; English is typed `Catalogue<typeof ar>`, so a missing or extra key, or a missing `{placeholder}`, is a `tsc` error | Possible with resource-type declaration merging; keys are strings, placeholders are not checked | Message ids are checked only after extraction; macro-generated ids |
| Arabic plurals (6 forms: zero, one, two, few 3-10, many 11-99, other) | A 20-line CLDR table per locale; deterministic in Jest; no dependency on `Intl.PluralRules` (Hermes `Intl` coverage is partial: verify in the spike, do not depend on it) | Uses `Intl.PluralRules`; may need `intl-pluralrules` polyfill on Hermes | ICU plurals via `@lingui/core`; needs the same `Intl.PluralRules` |
| Interpolation | `{name}` templates and function values | `{{name}}` | ICU |
| Bundle size | Roughly 1-2 KB of our own code | About 15 KB (i18next) + 8 KB (react-i18next) min+gz | About 3-5 KB runtime, plus a babel macro and compile step |
| OTA-friendliness | Pure JS, ships by OTA | `react-i18next` pure JS, but `expo-localization` is a **native module**: needs a new native build in all three apps | Pure JS runtime; needs a babel plugin and a compiled-catalogue build step in Metro |
| Jest (v29, jest-expo) ergonomics | Plain functions: `t(en, 'key')` testable with no provider mocks | Needs init and mocking of the detector; usually fine | Needs the macro transform in Jest config |
| One catalogue shared by the three mobile apps | A normal package under ADR-047 ("small stable packages") | Same | Same, plus extraction tooling per app |
| No duplicated business logic | Formatters live once in the package | Same, but plural and format code still ours | Same |
| New dependencies | **None** (ADR still needed for the new package) | 3 | 4 and tooling |
| Cost of being wrong | Low: the call surface (`t('key', params)`) matches i18next, so a swap later is mechanical | Low | Medium |

Decision: **in-house typed module**, called `@hawaleak/i18n`. It is deliberately i18next-shaped (`t`, namespaces by file, `{param}`) so that migrating away stays cheap. It adds no runtime dependency. Not adopting `expo-localization` in phase 0 is a deliberate choice: Arabic is the default (section 4), so reading the device locale is optional, and `expo-localization` is native, which would force a native build just to detect a language we do not use as default. If the founder later wants "follow the phone" (open question 2), add it then, with the other native changes in section 6.

Shape (sketch, not code to commit now):

- `packages/i18n/src/locales.ts`: `LOCALES = { ar: { dir: 'rtl', intl: 'ar-EG-u-nu-latn', pluralRule: ... }, en: { dir: 'ltr', intl: 'en-GB-u-nu-latn', ... } }`. Adding `fr` or `ur` is one entry (and a plural function).
- `packages/i18n/src/core.ts`: `createCatalogue(ar)` returns a typed `defineLocale<typeof ar>()`; values are `string | ((p) => string) | { one, two, few, many, other }`. `t(key, params?)` resolves `{count}` plurals by the active locale's rule and falls back to Arabic (never to the key), reporting the miss to Sentry in production.
- `packages/i18n/src/format.ts`: `formatNumber`, `formatDistance`, `formatDuration`, `formatTime`, `formatDay`, `formatRelative`, `formatList`, all with `-u-nu-latn` so digits stay Western everywhere (ADR-048 #6) and the Cairo time zone stays explicit as today. These replace `lib/format.ts` string-building (logic returns structure such as tone and minutes; words come from the catalogue), `lib/plurals.ts`, delivery's `MONTHS`, and `packages/utils/src/floors.ts` labels.
- `packages/i18n/src/testing.ts`: `assertParity(ar, en)`, `pseudoLocalise(catalogue)`.
- **Layout of catalogues:** common words and errors in the package (`common`, `errors`, `time`, `status`); each app keeps its feature catalogues beside its screens (`apps/mobile/src/i18n/account.ts` is already this shape). Apps share the package and never each other's screens, per [ADR-047](../decisions/ADR-047.md).
- **React API:** `useT()` returns `t`, `locale`, `dir` and `format`; re-renders on change. A non-React `t` for helpers that today return Arabic strings.
- **Package build:** `@hawaleak/i18n` builds with `tsc` to `dist/` like `types`, `utils` and `auth-core`, so each Expo app must declare it in `dependencies` (the missing `@hawaleak/utils` declaration broke the iOS EAS build on 2026-12-16, commit da0549e). Phase 0 includes the EAS dry run.

### 3.2 Next.js admin and landing: keep `next-intl`

Alternatives: keep `next-intl` (recommended); move everything onto the in-house module; switch to another web library.

Keep, because it already works for 1596 + 153 keys with zero drift, supports ICU plurals natively (Arabic's six forms included), is the documented rule in `docs/ai/architecture.md` §Next.js and `context.md` rule 6, and has server components support the in-house module would have to rebuild. What is missing is not a library but guards:

- type-safe keys through `next-intl`'s `IntlMessages` global declaration (`typeof en`), so `t('typo')` fails `tsc`;
- a key-parity test (already true today by hand) plus a placeholder-parity test;
- a "no digits drift" rule: `Intl` calls use `-u-nu-latn` (or deliberately not, see open question 3). Today admin uses `ar-EG` (Arabic-Indic digits) and `format-date.ts` uses `ar-SA`;
- move the 234 lines of hardcoded Arabic in admin `lib/` into the catalogue, except `plans-status.ts`, which is a hand-kept internal snapshot for staff and may stay Arabic-only (document that);
- verify landing's root-versus-`/ar` URL behaviour against ADR-025.

The web catalogues stay ICU JSON and the mobile catalogues stay TypeScript. Sharing one file format between the two would force an ICU runtime (about 20 KB) onto mobile for no user benefit; the shared things that matter (locale metadata, digit rule, plural rule definitions) live in `@hawaleak/i18n` and can be imported by the web apps too (`LOCALES`, formatters), which also removes the `ar-SA` versus `ar-EG` inconsistency.

## 4. Language selection and persistence

- **Default: Arabic**, regardless of the phone's language. The pilot is Faqous, Egypt; a phone set to English is common among Egyptians who still want Arabic apps, and ADR-048 and ADR-025 already commit to Arabic first. English is opt-in.
- **Switcher:** a row in the account screen of each app: "اللغة / Language", options "العربية" and "English" (always written in their own language, never translated). Not on the first-run screen.
- **Persistence:** a `useLanguageStore` (zustand `persist` over AsyncStorage), the same pattern as `apps/mobile/src/store/useThemeStore.ts` (`hawaleak-theme`); key `hawaleak-language`, one per app (each app has its own sandbox). Findings: `mobile-business` has no persisted theme store and no `@react-native-async-storage/async-storage` dependency (it has `expo-secure-store` only); its first native build (ADR-060 step C) is the cheap moment to add AsyncStorage. Delivery already persists to AsyncStorage by hand.
- **First paint:** the splash stays up (`SplashScreen.preventAutoHideAsync`, already in every `_layout.tsx`) until fonts and the language store are hydrated, so there is no flash of the wrong language.
- **API:** `@hawaleak/api-client` sends `Accept-Language: ar|en` from a `getLocale()` callback set by the app. The API ignores it at first (phase 4) and starts using it for server-built text only (section 7).
- **Who owns the truth:** the language store. `I18nManager.isRTL` is derived from it, never the reverse.

## 5. Direction (RTL/LTR) on React Native

What the platform does: `I18nManager.forceRTL(bool)` stores the choice natively but does **not** re-layout a running app; a reload is required. `Updates.reloadAsync()` (expo-updates 57; already used in `UpdateRequiredScreen.tsx:40`) reloads the JS and recreates the root view; in development use `DevSettings.reload()`. Whether `reloadAsync` alone is enough on both Android and iOS release builds (versus an app restart) must be confirmed on devices in a spike; if not, the fallback is a "closing the app to apply the language" message and `BackHandler`/manual relaunch on Android, and a prompt on iOS.

What must change natively (consumer app first; Business and Delivery at their first native build, via a small config plugin since their native folders are generated):

1. `AppDelegate.swift` and `MainApplication.kt` stop calling `forceRTL(true)` unconditionally. They call it only when no stored preference exists (React Native's own `I18nUtil` already persists the flag in `SharedPreferences` / `NSUserDefaults`), so a fresh install starts RTL with no flash and an English choice survives restarts.
2. iOS `CFBundleLocalizations` becomes `['ar', 'en']` (system keyboard, share sheet and permission dialogs) and the permission strings in `app.config.ts` (`cameraPermission`, `photosPermission` are Arabic literals) get per-locale `InfoPlist.strings` via the Expo config. Android declares `supportedLocales` the same way.
3. `ota-builds.json` / `runtimeVersion`: this is a native change, so `APP_VERSION` is bumped and the new JS is not sent to old binaries (the repo's runtime-version rule already does this).

What changes visually in English: layout mirrors to LTR (row order, back chevrons, drawer and sheet edges, swipe gestures, progress bars, sliders such as `SlideToConfirm`, `OpenSwitch` thumb direction); text aligns left; Latin text takes Plex's Latin glyphs; numbers keep Western digits (no change).

Audit approach (screen-by-screen, in the same PRs as the string migration):

- **Guard test** (same style as the existing "no colour literals" test guardrails): fails on `marginLeft/Right`, `paddingLeft/Right`, `borderLeft/RightWidth`, `left:`/`right:` offsets, `textAlign: 'left'|'right'`, `row-reverse` in `src/**`, with a ratchet allow-list for the current 5 + 12 hits, to be fixed first. Use `start/end`, `marginStart`, `insetInlineStart`, `alignSelf: 'flex-start'`.
- **Icons:** one `DirectionalIcon` (or `useDir().icon('forward')`) replaces the 24 per-site `I18nManager.isRTL ? ... : ...` ternaries. Expo vector chevrons do not auto-mirror.
- **Mixed-direction text:** keep the existing `ltr()` / LRI helpers for phones, times and emails; make them locale-aware (not needed in LTR).
- **Animations and gestures** that translate on X (`OpenSwitch`, `SlideToConfirm`, `RouteLine` rotation, carousels) get a `dirSign` from `useDir()`.
- **Maps:** Mapbox labels follow the style; set the style's `name` property per locale (Mapbox `text-field` with `{name_ar}` / `{name_en}`) in the map task.
- **Tests:** render each migrated screen in both locales (section 9) and assert `I18nManager`-independent direction via the provider.

## 6. Typography

- **No new font is needed.** Plex Sans Arabic's Latin is IBM Plex Sans, a neutral grotesque; Alexandria's Latin is a geometric sans that already matches the Alexandria Arabic headings the brand uses (wordmark in Alexandria ExtraBold). Both were verified to carry the full basic Latin set, digits and accented Latin.
- Keep the existing pairing: Alexandria for display, Plex for body, in both languages. Do a visual check of English line-height (the type scale is tuned for Arabic at 1.6+; English at 1.6 looks airy, so allow a smaller body line-height under `en` through a `lineHeightScale` in `useDir`).
- Arabic Alexandria dotless final ya is accepted by the founder (2026-12-16); this does not affect English.
- Bundle impact: zero (same TTFs).

## 7. Content and data

| String source | Today | Direction |
| :-- | :-- | :-- |
| App chrome and copy | Arabic literals | Catalogues, this plan |
| Area names, category names and plurals, attribute labels and CHOICE option labels | `nameAr/nameEn`, `pluralAr/pluralEn`, `labelAr/labelEn` already in DB and API | **No backend work.** Add `pick(locale, { ar, en })` in `@hawaleak/i18n`. Check that the admin forms make English mandatory so it is never empty (`Category` and `Area` already declare `nameEn String` non-null) |
| Place, business, building names and addresses, doctor names | `name` + `nameAr`, `address` + `addressAr` | User and collector content stays as entered. Show `nameAr || name` in Arabic and `name || nameAr` in English. Optional later: nullable `nameEn`. **Backend task, not part of this plan** |
| District | free text | Show as entered. **Backend task** if English districts matter: a small `District` table or `Area` children with both names |
| Enums and fixed labels (specialties, status, crowd levels, days, months, floors) | Labels in client or in `packages/types` / `packages/utils` | Move label tables out of `types`/`utils` into catalogues; `types` keeps only codes |
| API error messages | English `message`, a few `code`s; mobile regex-matches English text (`lib/saveError.ts`: `/outside every area/i`, `/category is not active/i`) and appends raw server text to an Arabic sentence | Stop shipping English `message` to users. Every user-facing failure gets a stable `code` (the 13 existing plus the rest of the ~96 files that throw), clients map `code -> catalogue key`, unknown codes fall back to a localized generic. Server messages stay English for logs |
| Push, SMS, e-mail text | None exist on `dev` | Design them with the locale from the start: the server stores `User.language` (from `Accept-Language` at sign-in and on change) and renders from a small server-side catalogue. Plan before building the first notification |
| Search synonyms and keywords | Arabic + English already in `Category.keywords` | Unchanged |

Schema direction (marked as a **backend task**, needs its own approval and ADR if it touches contracts): prefer nullable `nameEn`-style columns on `Place`/`Business`/`Building` over a generic translations table for now, because there are only two languages, the data is entered by hand in an admin that already has paired fields, and `pg_trgm` search indexes (ADR-051) stay simple. Revisit a `Translation(entity, id, field, locale, text)` table only when a third language needs place content.

## 8. Digits and formatting rules

| Item | Arabic | English |
| :-- | :-- | :-- |
| Digits | Western 0-9 ([ADR-048](../decisions/ADR-048.md) #6). Arabic-Indic only if the founder reverses it (question 3) | Western |
| Numbers, currency | `ar-EG-u-nu-latn`; currency is "ج.م" in Arabic and "EGP" in English | `en-GB-u-nu-latn` |
| Distance | "250 م", "1.2 كم" | "250 m", "1.2 km" |
| Time | `3:30 م`, 12-hour, Cairo zone explicit, never device zone | `3:30 PM`, Cairo zone explicit |
| Date | "15 ديسمبر 2026", Gregorian only (force `-u-ca-gregory`; `ar-SA` defaults to Hijri in some engines) | "15 Dec 2026" |
| Relative | النهارده / امبارح / من 3 يوم | Today / Yesterday / 3 days ago |
| Plurals | zero/one/two/few/many/other (CLDR `ar`) | one/other |
| Phones, emails, URLs | LTR isolate (`ltr()`) | plain |
| Lists | "أ، ب و ج" | "A, B and C" |

The Hermes `Intl` coverage for `formatToParts` with a time zone is already relied on by `lib/format.ts` and works; `-u-nu-latn` and `-u-ca-gregory` need a short on-device spike (iOS and Android release builds) before the formatters are written.

## 9. Testing strategy

1. **Key and placeholder parity**: types catch it at compile time for TS catalogues; a Jest test per app also compares exported catalogues so a `// @ts-expect-error` cannot hide a gap. For web, a script compares `messages/ar.json` and `en.json` keys, ICU placeholders and plural forms (the 1596 + 153 keys already match: this keeps them so). CI runs both in `pnpm test`.
2. **Missing-key detection**: the in-house `t()` throws in tests (and warns plus falls back to Arabic in production, reporting to Sentry), so a stale key fails a test, not a user.
3. **No-hardcoded-Arabic ratchet**: a test scans `src/**` for Arabic literals outside `src/i18n/**` and fixtures, with a per-file allow-list that only shrinks. Today: 156 / 40 / 8 files. This turns "no hardcoded user-facing strings, ever" (`context.md` rule 6) from a policy into a gate, and it is how the screen-by-screen phase measures progress.
4. **Physical-direction guard** (section 5).
5. **Pseudo-locale** `en-XA`: expands text by about 40 percent and wraps in brackets, selectable in development builds only; used to catch truncation and un-migrated strings visually.
6. **Screen tests in both locales**: existing React Native Testing Library screen tests get a `renderWithLocale(ui, 'ar' | 'en')` helper; Arabic stays the default so the 57 + 6 + 4 test files that assert Arabic keep passing unchanged during migration. Tests that match copy should move to `t('key')` assertions when their screen migrates, not before (churn without value).
7. **Plural tests**: table-driven for 0, 1, 2, 3, 10, 11, 99, 100, 101, 102 in Arabic.
8. **Device checks** (manual, per `mobile-ecosystem.md` §8): switch AR -> EN -> AR on iOS and Android release builds; kill and relaunch; check keyboard, back gesture, sheets, maps, push deep links.
9. **Web**: Playwright-less for now; admin and landing render tests of one page in both locales.

## 10. Phased rollout

Sizes: S under a day, M one to three days, L about a week or more, for one person with AI help. Mobile phases touch only mobile apps and packages; the API is untouched until phase 5, matching the "no backend changes in UI tasks" rule.

| Phase | Scope | Size | Gate |
| :-- | :-- | :-- | :-- |
| **P0 Infrastructure** | `packages/i18n` (core, plurals, formatters, testing helpers), `useLanguageStore`, provider, `useDir`, `DirectionalIcon`, parity and no-hardcoded-Arabic and direction guard tests; EAS install dry run; Hermes `Intl` spike; reload-on-device spike (AR to EN to AR) | M | Spikes recorded in the PR; guard tests green with allow-lists |
| **P1 Consumer account screen** | Move `src/i18n/account.ts` (from the account screens in flight) onto the package; add the language row; English catalogue for it. First end-to-end proof, still Arabic default | S | Switching language on a device flips text and direction |
| **P2 Native direction support (consumer)** | `AppDelegate.swift` and `MainApplication.kt` stop forcing RTL when a preference exists; `CFBundleLocalizations`, `InfoPlist` strings; bump `APP_VERSION`; native build and TestFlight/Play internal | M | Needs a native build; do together with the next planned native build, not a separate one |
| **P3a Consumer screens** | Screen by screen: home, search, place, doctor, categories, saved, owner flows, login, update screens. Migrate `lib/format.ts`, `plurals.ts`, `saveError.ts`, `ownerClaims.ts`; swap `builtinCategories` display to `pick()`. Each PR: strings, physical-direction fixes, both-locale test | L (about 150 files, about 1100 strings) | Allow-list shrinks every PR; ships over OTA after P2 |
| **P3b Business app** | `shopFront`, `team`, `profile` libs and screens; add AsyncStorage; native plugin at first native build | M | Same |
| **P3c Delivery app** | `strings.ts` becomes the catalogue (mechanical); two direction-sensitive widgets | S | Same |
| **P4 Web guards** | Type-safe keys, parity script in CI, admin `lib/` literals, digit and calendar consistency, landing URL check against ADR-025 | S | CI |
| **P5 API messages** | Error `code` on every user-reachable failure, clients map codes; `Accept-Language` parsing and `User.language`; stop regex on English text; server catalogue for the first notification | M | Backend task, own approval, contract change |
| **P6 DB content** | Nullable English fields for places, businesses, buildings; admin forms; backfill plan; search impact | M-L | Backend task, own ADR if search changes |
| **P7 Third language** | Catalogue file, plural function, LOCALES entry, store listing | S | When a market needs it |

Suggested order between P3 apps: consumer account (P1), Delivery (smallest, proves the package in a second app), consumer screens, Business, since [ADR-060](../decisions/ADR-060.md) puts Delivery and Business native builds earlier than consumer screen work. P2 must join the next native build of each app.

### Risks

- **Reload does not fully re-layout on one platform** (Android activity direction, iOS semantic content attribute). Mitigation: the P0 device spike before any screen is migrated; fallback is "restart the app".
- **Native build coupling.** Direction switching cannot ride OTA ([release-policy](../ai/release-policy.md)). Mitigation: bundle with an already planned native build; the English catalogue can ship earlier with Arabic-only direction, hidden behind a dev flag.
- **Hardcoded Arabic is the product's tone** (colloquial Egyptian). Machine-translated English will feel off. Mitigation: the founder reviews the English catalogue; copy lives in small files that diff cleanly.
- **Copy-matching tests** (57 + 6 + 4 + 35 files) churn. Mitigation: Arabic stays the default so they keep passing; migrate assertions per screen.
- **Package consumption on EAS** (da0549e): a new workspace package must be declared and built there. Mitigation: phase 0 dry run.
- **Contradicting rules.** ADR-048 #1 says "Arabic-only. English/LTR is a later, separate track"; `context.md` says English is first-class; the 3-month plan does not mention English at all. Resolved by ADR-061 plus the explicit approval it asks for.
- **Search and slugs**: English place names will not be searchable until content has `nameEn` (phase 6); consumers searching in English see Arabic-keyword matches only.
- **Scope creep into the Faqous pilot**: the pilot ends Jan 2027. Mitigation: nothing in P0-P2 changes Arabic behaviour.

## 11. Open questions for the founder (recommended answers first)

1. **Default language?** Arabic always; English is opt-in in settings. (Recommended: Arabic.)
2. **Follow the phone's language on first launch?** No for now. It costs a native module (`expo-localization`) and an Egyptian with an English phone usually wants Arabic. Revisit with real beta feedback.
3. **Digits in Arabic mode: Western or Arabic-Indic?** Keep Western (ADR-048 #6, and the web admin switches to Western to match). Arabic-Indic would be one formatter flag later.
4. **Which Arabic?** One Arabic catalogue, Egyptian colloquial as written today for the consumer and rider apps. Do the admin and landing keep modern standard Arabic as they are? (Recommended: yes, as they are.)
5. **Who writes and reviews the English?** The founder reviews every English string of the consumer app before it ships; AI drafts. (Recommended; the copy tone is a brand decision.)
6. **Order of apps?** Consumer account first, then Delivery, consumer screens, Business. All three get the switcher; none ships English before P2's native build for that app.
7. **Is the English release gated to a store version?** Yes: P2 needs a native build, so English becomes available at the next store release of each app, not by OTA.
8. **English for place content?** Not now. Show names as entered; add nullable `nameEn` in a separate backend task once collectors can enter it.
9. **Third language?** Not planned; the design only guarantees it is a catalogue plus a plural rule. (Recommended: no commitment.)
10. **Admin and landing English polish?** Keep as they are; add guards only.
11. **Approve the new package `@hawaleak/i18n` with no new runtime dependency, and the amendment of ADR-048 #1 ("Arabic-only")?** (This is what ADR-061 asks for.)

## 12. Surprises

- The database and API are already bilingual for categories, areas and attribute labels, and the mobile app carries the English half but never renders it.
- Native startup code forces RTL on every launch in the consumer app, which silently turns "English later" into a native-build task.
- Server error text is matched by regex on the client (`lib/saveError.ts`) and raw server text can end up inside an Arabic sentence.
- Admin shows Arabic-Indic digits (`ar-EG`) while mobile and the design system promise Western digits, and `format-date.ts` uses `ar-SA`.
- Landing middleware looks like `/ar` is a real prefix, while ADR-025 says Arabic lives at the root; needs a check, not a conclusion.
- `context.md` rule 6 (`messages/en.json` and `ar.json`, no hardcoded strings) is true for the web and false for all three mobile apps today (about 1500 hardcoded lines).
- Business has no persisted theme store and no AsyncStorage dependency.

## How the counts were made

Python script walking `src` (and `app`, `messages`) of each package, counting lines with characters in U+0600 to U+06FF, split into source, test and JSON; direction counts by `grep -E` for physical and logical style properties over non-test `.ts/.tsx`; Latin coverage by reading the TTF `cmap` tables in `node_modules/.pnpm/@expo-google-fonts+*`; key parity by loading the JSON files. Numbers are approximate and meant for sizing, not for budgets.
