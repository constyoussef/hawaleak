# SKILLS.md — Hawaleak Project Knowledge Base

This file is the agent's source of truth for all architectural decisions, domain rules, and coding conventions in the Hawaleak monorepo. Read this before writing any code.

---

## 1. Project Identity

**Hawaleak** is a place-discovery platform for Egypt. Users discover nearby cafes, restaurants, pharmacies, barbershops, and supermarkets. The core differentiator is **live crowd status** — users physically inside a place can report how busy it is, earning loyalty points in return.

**Supported locales:** English (`en`) and Arabic (`ar`) with full RTL support.

---

## 2. Monorepo Structure

```
root/
├── apps/
│   ├── api/              # NestJS + Prisma + PostgreSQL
│   ├── mobile/           # Expo + Mapbox
│   └── web/
│       ├── landing/      # Public marketing site
│       ├── admin/        # Super-admin panel
│       └── dashboard/    # Place-owner dashboard (role-based per PlaceType)
├── packages/
│   ├── ui/               # @hawaleak/ui — shared Shadcn components
│   ├── types/            # @hawaleak/types — shared TS types & enums
│   └── utils/            # @hawaleak/utils — shared utility functions
```

**Package manager:** pnpm  
**Build system:** Turborepo  
**All internal packages are scoped:** `@hawaleak/*`

---

## 3. Domain Model

### PlaceType Enum
```ts
enum PlaceType {
  RESTAURANT
  CAFE
  PHARMACY
  BARBERSHOP
  SUPERMARKET
}
```

### Place-Type Feature Matrix
| Feature        | RESTAURANT | CAFE | PHARMACY | BARBERSHOP | SUPERMARKET |
|----------------|------------|------|----------|------------|-------------|
| Crowd Status   | ✅ | ✅ | ✅ | ✅ | ✅ |
| Hours / Info   | ✅ | ✅ | ✅ | ✅ | ✅ |
| Menu Items     | ✅ | ✅ | ❌ | ❌ | ❌ |
| Orders         | ✅ | ❌ | ❌ | ❌ | ❌ |
| Products       | ❌ | ❌ | ✅ | ❌ | ✅ |
| Prescriptions  | ❌ | ❌ | ✅ | ❌ | ❌ |
| Appointments   | ❌ | ❌ | ❌ | ✅ | ❌ |
| Staff          | ❌ | ❌ | ❌ | ✅ | ❌ |
| Inventory      | ❌ | ❌ | ❌ | ❌ | ✅ |

### UserRole Enum
```ts
enum UserRole {
  USER          // Regular app user
  PLACE_OWNER   // Owns one or more places, accesses dashboard
  ADMIN         // Super-admin, accesses admin panel
}
```

### CrowdStatus Enum
```ts
enum CrowdStatus {
  LOW
  MODERATE
  HIGH
}
```

---

## 4. Crowd Status System

### How it works
1. A user opens the mobile app near a place.
2. The app verifies they are physically present using one or more methods.
3. The user submits a crowd status report (`LOW` / `MODERATE` / `HIGH`).
4. They earn loyalty points for the report.
5. The place's `crowdStatus` field is updated (latest-wins or weighted average — TBD).

### Verification Methods
| Method | How | Notes |
|--------|-----|-------|
| `GPS` | Geofence radius ~50–100m around place coordinates | Primary method, always checked |
| `WIFI` | Match device's connected SSID to place's registered network | Optional, set up by place owner |
| `QR` | Scan static QR code placed inside the venue | Fallback, gives bonus points |

**Rule:** A `CrowdUpdate` must include a `verificationMethod`. The backend must validate GPS coordinates server-side before accepting a submission. Never trust client-only GPS.

### Gamification
- Each crowd update earns the user loyalty points.
- QR check-in earns more points than GPS alone.
- Loyalty points are stored on the `User` model as `loyaltyPoints: Int`.

---

## 5. Stack Decisions & Rationale

### Backend — `apps/api`
| Tech | Choice | Why |
|------|--------|-----|
| Framework | NestJS | Modular, decorator-based, scales well |
| ORM | Prisma 5+ | Type-safe, great DX, migrations built-in |
| Database | PostgreSQL | Relational, supports geospatial via PostGIS if needed later |
| Auth | Passport.js + JWT | Standard, flexible, works with NestJS guards |
| Validation | class-validator + class-transformer | Works natively with NestJS pipes |
| Password | bcryptjs | Standard, no native module needed |

### Web — `apps/web/*`
| Tech | Choice | Why |
|------|--------|-----|
| Framework | Next.js 15 (App Router) | RSC, streaming, excellent DX |
| Auth | Auth.js v5 (next-auth@beta) | Credentials provider wired to API |
| i18n | next-intl | Best-in-class for App Router + RTL |
| UI | Shadcn/ui + Tailwind | Composable, accessible, unstyled base |
| Components | @hawaleak/ui | Shared across all web apps |

### Mobile — `apps/mobile`
| Tech | Choice | Why |
|------|--------|-----|
| Framework | Expo (SDK 51+) | Managed workflow, fast iteration |
| Routing | expo-router | File-based, same mental model as Next.js |
| Maps | Mapbox (@rnmapbox/maps) | Better control than Google Maps, custom styles |
| Location | expo-location | Handles GPS permissions cleanly |
| Data fetching | TanStack Query | Server state, caching, background refetch |
| HTTP | axios | Interceptors for auth token injection |
| State | Zustand | Lightweight, no boilerplate |

---

## 5.1 Design System — Premium Heritage Dark

| Token | Color / Hex | Description |
|-------|-------------|-------------|
| **Primary** | `#B4232A` | Crimson / Egyptian Red — main brand CTA, accents, active states |
| **Secondary** | `#F5F5DC` | Warm Beige — pill badges, card borders, subtle highlights |
| **Tertiary** | `#FFFDD0` | Soft Cream / Ivory — text accents, light container backgrounds |
| **Neutral** | `#1A1A1A` | Obsidian Charcoal — primary dark background, cards, dark surface elements |
| **Font Family** | `Cairo` | Google Font for headlines, body, labels (en & ar RTL support) |

### Design Principles:
1. **Modern Dark Aesthetics**: Premium Obsidian Charcoal (`#1A1A1A`) baseline with rich Crimson (`#B4232A`) active accents.
2. **Typography**: Use `Cairo` across both web and mobile for unified bilingual brand identity.
3. **Component Variants**:
   - `Primary`: `#B4232A` background, light text
   - `Secondary`: `#F5F5DC` background, dark text
   - `Inverted`: Light surface button
   - `Outlined`: Bordered variant with transparent surface
4. **Pill & Action Elements**: Rounded pill controls, search bars with `#1A1A1A` surface, and soft circle action buttons.

---

## 6. API Conventions

### Response Shape
All API responses follow this shape:
```ts
// Success
{ data: T, message?: string }

// Paginated
{ data: T[], total: number, page: number, pageSize: number }

// Error (NestJS default exception filter)
{ statusCode: number, message: string, error: string }
```

### Auth
- JWT access token in `Authorization: Bearer <token>` header
- Token payload: `{ sub: userId, role: UserRole, email: string }`
- Guards: `JwtAuthGuard` for protected routes, `RolesGuard` for role checks

### Module Structure (NestJS)
Each feature module must follow:
```
modules/
  <feature>/
    <feature>.module.ts
    <feature>.controller.ts
    <feature>.service.ts
    dto/
      create-<feature>.dto.ts
      update-<feature>.dto.ts
    entities/
      <feature>.entity.ts   # Optional, use Prisma types directly when possible
```

---

## 7. Dashboard Navigation Rules

The dashboard is a single Next.js app that adapts its sidebar based on the logged-in owner's `place.type`.

```ts
const commonNav = ["overview", "crowd-status", "analytics", "settings"]

const typeNav: Record<PlaceType, string[]> = {
  RESTAURANT: ["menu", "orders"],
  CAFE: ["menu"],
  BARBERSHOP: ["appointments", "staff"],
  PHARMACY: ["products", "prescriptions"],
  SUPERMARKET: ["products", "inventory"],
}
```

**Rule:** Never render a route that doesn't belong to the place type. Guard both the sidebar link and the page itself.

---

## 8. i18n & RTL Rules

- All user-facing text must use `next-intl` translation keys — no hardcoded strings.
- Arabic locale sets `dir="rtl"` on the `<html>` element.
- Tailwind RTL: use logical properties (`ms-`, `me-`, `ps-`, `pe-`) instead of `ml-`, `mr-`, `pl-`, `pr-`.
- All `Place` models have bilingual fields: `name` (EN) and `nameAr` (AR). Same for `address` / `addressAr`.
- Date formatting must use `formatDate(date, locale)` from `@hawaleak/utils`.

---

## 9. Shared Package Rules

### `@hawaleak/types`
- Source of truth for all TypeScript types and enums.
- Import from here in ALL apps — never redefine types locally.
- Changes here must be backwards-compatible or versioned.

### `@hawaleak/utils`
- Only pure functions — no side effects, no API calls.
- Must import types from `@hawaleak/types`.
- Key exports: `cn()`, `formatDate()`, `getPlaceTypeLabel()`, `crowdStatusColor()`.

### `@hawaleak/ui`
- Shadcn components re-exported for all web apps.
- No business logic inside UI components.
- Components must support both LTR and RTL out of the box.

---

## 10. Environment Variables

### `apps/api`
```
DATABASE_URL=postgresql://user:password@localhost:5432/hawaleak
JWT_SECRET=
JWT_EXPIRES_IN=7d
PORT=3000
```

### `apps/web/landing`, `apps/web/admin`, `apps/web/dashboard`
```
NEXTAUTH_URL=
NEXTAUTH_SECRET=
NEXT_PUBLIC_API_URL=http://localhost:3000
```

### `apps/mobile`
```
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_MAPBOX_TOKEN=
```

---

## 11. Hard Rules (Never Violate)

1. **Never duplicate shared code** — if it's used in 2+ apps, it belongs in `packages/`.
2. **Never trust client GPS alone** — always validate coordinates server-side.
3. **Never hardcode strings** — use `next-intl` keys for all user-facing text.
4. **Never expose `DATABASE_URL` or `JWT_SECRET`** — they must stay server-side only.
5. **Never use `mr-` / `ml-` / `pl-` / `pr-`** — use logical Tailwind properties for RTL compatibility.
6. **Never render type-specific dashboard pages** to a place type that doesn't own that feature.
7. **`packages/ui` is web-only** — do not import it in `apps/mobile`.
8. **Never include deprecated `"baseUrl": "."`** in `tsconfig.json` files — path mapping works natively with `"moduleResolution": "bundler"`.
