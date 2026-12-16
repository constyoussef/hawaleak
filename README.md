# Hawaleak (حواليك) 📍

> **Next-gen place-discovery & live crowd-reporting platform tailored for Egypt.**

Hawaleak enables users to discover nearby venues — cafes, restaurants, pharmacies, barbershops, and supermarkets — while providing verified, real-time crowd status reports (Low, Moderate, High) in exchange for loyalty points.

---

## 🚀 Key Features

- **📍 Live Crowd Reporting & Verification**: Real-time crowd level updates powered by a 3-tier anti-fraud verification engine:
  - **GPS Geofencing** ($\le$100m proximity) $\rightarrow$ 5 points
  - **WiFi Matching** (venue SSID verification) $\rightarrow$ 8 points
  - **In-Venue QR Scan** $\rightarrow$ 10 points
- **🏬 Multi-Type Venue Ecosystem**: Custom feature sets for `RESTAURANT`, `CAFE`, `PHARMACY`, `BARBERSHOP`, and `SUPERMARKET`.
- **🌐 Internationalization (i18n)**: Built from the ground up for **English** and **Arabic (RTL)** with seamless layout mirroring using Tailwind logical properties.
- **📱 Cross-Platform Experience**:
  - **Hawaleak** (`apps/mobile`): interactive map discovery via Mapbox & location-based services, for consumers (and staff field collection).
  - **Hawaleak Business** (`apps/mobile-business`): owners and their teams keep a place's hours, contacts, photos and, later, menu current, and request riders. Owner mode in the consumer app stays until Business replaces it.
  - **Hawaleak Delivery** (`apps/mobile-delivery`): the rider app, behind the `RIDERS` API flag.
  - **Super-Admin Panel**: System management, venue verification, and reporting audit trails.
  - **Public Landing Page**: SEO-optimized marketing site with localized content.

---

## 🏗️ Monorepo Architecture

Hawaleak is built as a high-performance monorepo using **pnpm workspaces** and **Turborepo**.

```text
hawaleak/
├── apps/
│   ├── api/          # NestJS backend API (Prisma ORM + PostgreSQL)
│   ├── mobile/       # Hawaleak: Expo / React Native consumer app (Mapbox + Expo Router)
│   ├── mobile-business/  # Hawaleak Business: owner app (Expo)
│   ├── mobile-delivery/  # Hawaleak Delivery: rider app (Expo)
│   └── web/
│       ├── landing/  # Next.js 15 public landing page (next-intl)
│       └── admin/    # Next.js 15 super-admin management panel
├── packages/
│   ├── types/        # Shared TypeScript interfaces, DTOs, & domain enums
│   ├── utils/        # Shared utility functions & validation logic
│   └── ui/           # Shared Tailwind CSS + Shadcn UI component library
```

---

## 🛠️ Tech Stack

| Domain | Technologies |
| :--- | :--- |
| **Monorepo & Build Tooling** | `pnpm`, Turborepo |
| **Backend Framework** | NestJS, Passport.js, JWT, RxJS |
| **Database & ORM** | PostgreSQL, Prisma ORM |
| **Mobile App** | React Native, Expo, Expo Router, `@rnmapbox/maps`, Zustand, TanStack Query |
| **Web Frameworks** | Next.js 15 (App Router), React 19 |
| **Styling & Design System** | **Premium Heritage Dark** (`Cairo` Font, `#B4232A` Primary, `#F5F5DC` Beige, `#1A1A1A` Obsidian), Tailwind CSS, Shadcn UI |
| **i18n & Localization** | `next-intl` (English & Arabic RTL) |

---

## 🎨 Design System — Premium Heritage Dark

- **Baseline Theme**: Obsidian Dark (`#1A1A1A`) surface palette.
- **Brand Colors**:
  - **Primary**: `#B4232A` (Egyptian Crimson Red)
  - **Secondary**: `#F5F5DC` (Warm Beige)
  - **Tertiary**: `#FFFDD0` (Soft Ivory)
  - **Neutral**: `#1A1A1A` (Dark Obsidian Charcoal)
- **Typography**: `Cairo` font family for both English and Arabic (RTL).
- **Component Design**: Pill controls, rounded dark cards, and primary crimson action buttons.

---

## 💻 Getting Started

### Prerequisites

Ensure you have the following installed on your machine:

- **Node.js**: `^20.0.0` or higher
- **pnpm**: `^9.0.0` (Do not use `npm` or `yarn`)
- **PostgreSQL**: Running instance locally or via Docker

### 1. Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/constyoussef/hawaleak.git
cd hawaleak
pnpm install
```

### 2. Environment Setup

Create environment variables for the API and apps:

```bash
# In apps/api/.env
DATABASE_URL="postgresql://user:password@localhost:5432/hawaleak?schema=public"
JWT_SECRET="your-super-secret-jwt-key"
PORT=4700
```

### 3. Database Migration

Run Prisma migrations to setup your database schema:

```bash
pnpm --filter @hawaleak/api prisma migrate dev
```

### 4. Running the Project

Start all applications in development mode using Turborepo:

```bash
pnpm dev
```

To run a specific application individually:

```bash
# Start backend API
pnpm --filter @hawaleak/api dev

# Start mobile app (Expo)
pnpm --filter @hawaleak/mobile start

# Start admin panel
pnpm --filter @hawaleak/admin dev

# Start public landing page
pnpm --filter @hawaleak/landing dev
```

---

## 📜 Available Scripts

| Script | Description |
| :--- | :--- |
| `pnpm dev` | Starts all apps in development mode via Turbo |
| `pnpm build` | Builds all packages and applications for production |
| `pnpm typecheck` | Runs TypeScript typechecks across the entire monorepo |
| `pnpm lint` | Runs linter across all projects |

---

## 📄 License

Private repository. All rights reserved.
