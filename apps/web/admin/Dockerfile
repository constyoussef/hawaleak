# --- STAGE 1: Build ---
FROM node:22-alpine AS build
WORKDIR /app

# Enable pnpm
RUN npm install -g pnpm@10

# Copy workspace configuration and dependency lockfiles
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json .npmrc ./
COPY packages/types/package.json ./packages/types/
COPY packages/tokens/package.json ./packages/tokens/
COPY packages/utils/package.json ./packages/utils/
COPY packages/ui/package.json ./packages/ui/
COPY apps/web/admin/package.json ./apps/web/admin/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY packages ./packages
COPY apps/web/admin ./apps/web/admin

# Build workspace deps that ship compiled dist (types, tokens, utils) first —
# turbo does ^build locally, Docker must do it explicitly. ui is
# transpiled from source by Next (main: src/index.ts) and needs no build.
# Sentry (browser + server). Baked in at build time; empty = Sentry off.
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG NEXT_PUBLIC_SENTRY_RELEASE=""
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SENTRY_RELEASE=$NEXT_PUBLIC_SENTRY_RELEASE
ARG NEXT_PUBLIC_MAPBOX_TOKEN=""
ENV NEXT_PUBLIC_MAPBOX_TOKEN=$NEXT_PUBLIC_MAPBOX_TOKEN
RUN pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/tokens build \
  && pnpm --filter @hawaleak/utils build \
  && pnpm --filter @hawaleak/admin build && mkdir -p apps/web/admin/public

# --- STAGE 2: Runner ---
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Copy standalone build assets
COPY --from=build /app/apps/web/admin/public ./apps/web/admin/public
COPY --from=build /app/apps/web/admin/.next/standalone ./
COPY --from=build /app/apps/web/admin/.next/static ./apps/web/admin/.next/static

EXPOSE 4702
ENV PORT=4702

# Next.js standalone runner runs server.js at root level of standalone output
CMD ["node", "apps/web/admin/server.js"]
