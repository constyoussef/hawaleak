# Architecture

Read this when a task touches module structure, data flow, the Prisma
schema, navigation structure, state management, or adds a new dependency.

## Backend (`apps/api`)

- **Framework**: NestJS (v11), TypeScript strict mode.
- **Module layout**: every feature under `src/modules/<name>/` follows
  `<name>.module.ts` / `<name>.controller.ts` / `<name>.service.ts` /
  `dto/`. Mirror this for new features rather than inventing a new layout.
  Controllers are thin; business logic lives in services; DTOs validate
  with `class-validator` decorators on every request body.
- **ORM**: Prisma (v7) via `@prisma/adapter-pg` over `pg`, PostgreSQL.
  Single schema at `apps/api/prisma/schema.prisma`, loaded via
  `prisma.config.ts` in the package root. Primary keys use `cuid()`.
  Auth is Passport.js + JWT (access token only), guards:
  `JwtAuthGuard` + `RolesGuard` with `@Roles(UserRole.X)`.
- **API responses**: success `{ data: T, message? }`, paginated
  `{ data: T[], total, page, pageSize }`; errors are the NestJS default
  exception filter shape. Never leak raw Prisma errors to clients.
- **Testing**: Jest v29 + `ts-jest` (config in `package.json`). Every
  constructor-injected dependency in a `.spec.ts` needs a matching mock
  provider — see [`testing-policy.md`](./testing-policy.md).

## Web (`apps/web/*`)

- **Framework**: Next.js App Router only — no `pages/` directories.
  Server Components by default; `"use client"` only when interactivity is
  needed. Route protection via `middleware.ts` session checks.
- **i18n**: `next-intl` with `messages/en.json` + `messages/ar.json` per
  app. Arabic sets `dir="rtl"` on `<html>`. Use Tailwind **logical**
  properties (`ms-`, `me-`, `ps-`, `pe-`) — never `ml-`/`mr-`/`pl-`/`pr-`.
- **UI**: Shadcn/ui + Tailwind via `@hawaleak/ui`, following the
  **Premium Heritage Dark** design system: Primary Crimson `#B4232A`,
  Secondary Warm Beige `#F5F5DC`, Tertiary Soft Ivory `#FFFDD0`, Neutral
  Obsidian `#1A1A1A`, Cairo font for EN + AR.
- **Dashboard gating**: the place-owner dashboard adapts its sidebar and
  routes to the logged-in owner's `place.type`. Never render a route that
  doesn't belong to the place type — guard both the sidebar link and the
  page itself. Admin panel admits only `UserRole.ADMIN`; dashboard only
  `UserRole.PLACE_OWNER`; landing is public.

## Mobile (`apps/mobile`)

- **Framework**: Expo (SDK 57) + expo-router (file-based routing under
  `src/app/`), New Architecture, NativeWind.
- **Layout**: screens in `src/app/`, components in `src/components/`,
  global state (auth/user) in Zustand stores under `src/store/`, server
  state through TanStack Query hooks under `src/hooks/`. HTTP goes through
  the axios instance with a JWT interceptor — never `fetch()` directly.
  Request location permissions before using `expo-location`; handle denial
  gracefully. Never hardcode coordinates or place IDs.
- **Maps/location**: Mapbox (`@rnmapbox/maps`) + `expo-location`.
- **Theme (light + dark)**: all colors live in `src/theme/tokens.ts`
  (Heritage palette, glass levels, wash, `MEDIA` for photo/video chrome).
  Components never contain color literals — style with
  `const makeStyles = (t: Theme) => StyleSheet.create({...})` +
  `useThemedStyles(makeStyles)`. Appearance follows the system unless
  the user picks Light/Dark in Profile (`useThemeStore`, persisted).
  `tokens.test.ts` checks WCAG contrast of text over every glass level —
  run it whenever tokens change.
- **Liquid Glass** (`src/components/glass`), modelled on loula-store's
  web glass system:
  - `<Glass level="thin|regular|thick">` — thin for chips, inputs and
    small floating buttons; regular for bars and headers; thick for
    panels with paragraphs (sheets, the map place card). It renders
    native Liquid Glass on iOS 26, material blur on older iOS, a tinted
    surface on Android, and an opaque surface under Reduce Transparency.
    `<GlassGroup>` lets neighbouring glass merge/morph on iOS 26.
  - Glass is for the **navigation/floating layer only**. Feed and list
    cards are flat `surface` (no live blur in scrolling lists). Never
    nest glass inside glass — use a flat `surface2` panel inside.
  - Primary actions are solid `brand`, never glass.
  - Reels and the place screen are **always-dark media**: dark glass
    (`forceScheme="dark"`), `MEDIA` tokens and `useMediaStatusBar()`,
    in both themes.
  - Tabs are `NativeTabs` (`expo-router/unstable-native-tabs`): system
    glass tab bar. Content scrolls under it; anchor floating UI with
    `<BottomOverlay>` (native bottom safe area includes the tab bar),
    never with hard-coded `bottom:` offsets.
  - `expo-glass-effect` / `expo-blur` are native modules — adding or
    upgrading them needs a dev-client rebuild (`expo run:ios`).

## Shared packages

- `@hawaleak/types` — types and enums only. No logic, no imports from
  other `@hawaleak/*` packages. Never redefine a shared type locally in an
  app; changes must be backwards-compatible for all consumers.
- `@hawaleak/utils` — pure functions only (e.g. `cn()`, `formatDate()`,
  `crowdStatusColor()`). May import from `@hawaleak/types`.
- `@hawaleak/ui` — web-only components; do **not** import it in
  `apps/mobile`. No business logic inside UI components; both LTR and RTL
  must work out of the box.
- Rule of thumb: code used by 2+ apps belongs in `packages/`.

## TypeScript config rule

Do not include `"baseUrl": "."` or `"ignoreDeprecations"` in
`tsconfig.json` files — with `"moduleResolution": "bundler"` path aliases
work natively, and the deprecated form triggers TS 6.0 `TS5101` errors.

## Toolchain notes

- **pnpm 10** (pinned via corepack in root `package.json`). pnpm 10 blocks
  dependency postinstall scripts by default — after a fresh install,
  generate the Prisma Client explicitly:
  `pnpm --filter @hawaleak/api prisma:generate`
- Builds orchestrated by Turborepo (`pnpm dev` / `pnpm build` /
  `pnpm typecheck` at the root).
