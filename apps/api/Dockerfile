# --- STAGE 1: Base ---
FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl
RUN npm install -g pnpm@10

# --- STAGE 2: Install & Build ---
FROM base AS build
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json .npmrc ./
COPY packages/types/package.json ./packages/types/
COPY packages/utils/package.json ./packages/utils/
COPY packages/ui/package.json ./packages/ui/
COPY apps/api/package.json ./apps/api/
# prisma.config.ts tells Prisma where the multi-file schema folder is.
COPY apps/api/prisma.config.ts ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @hawaleak/api prisma:generate
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/utils build \
  && pnpm --filter @hawaleak/api build

# --- STAGE 3: Production Runner ---
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl

# Copy root node_modules (.pnpm virtual store with actual package files)
COPY --from=build /app/node_modules ./node_modules

# Copy the API package keeping the workspace structure so symlinks resolve correctly
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/prisma.config.ts ./apps/api/prisma.config.ts
COPY --from=build /app/apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/dist ./apps/api/dist
# Runtime imports of workspace packages (@hawaleak/types enums) resolve
# through the symlinked workspace layout — carry the built packages too
COPY --from=build /app/packages ./packages

# Run from within the api package so Node resolves modules via apps/api/node_modules
WORKDIR /app/apps/api

EXPOSE 4700
ENV PORT=4700
# Sentry release tag (the deployed git sha); SENTRY_DSN comes from .env.
ARG SENTRY_RELEASE=""
ENV SENTRY_RELEASE=$SENTRY_RELEASE

CMD ["node", "dist/src/main"]
