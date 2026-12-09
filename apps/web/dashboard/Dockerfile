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
COPY apps/web/dashboard/package.json ./apps/web/dashboard/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY packages ./packages
COPY apps/web/dashboard ./apps/web/dashboard

# Build workspace deps that ship compiled dist (types, tokens, utils) first —
# turbo does ^build locally, Docker must do it explicitly. ui is
# transpiled from source by Next (main: src/index.ts) and needs no build.
RUN pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/tokens build \
  && pnpm --filter @hawaleak/utils build \
  && pnpm --filter @hawaleak/dashboard build && mkdir -p apps/web/dashboard/public

# --- STAGE 2: Runner ---
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Copy standalone build assets
COPY --from=build /app/apps/web/dashboard/public ./apps/web/dashboard/public
COPY --from=build /app/apps/web/dashboard/.next/standalone ./
COPY --from=build /app/apps/web/dashboard/.next/static ./apps/web/dashboard/.next/static

EXPOSE 4703
ENV PORT=4703

# Next.js standalone runner runs server.js at root level of standalone output
CMD ["node", "apps/web/dashboard/server.js"]
