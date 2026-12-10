import { sentryOptions } from "@hawaleak/utils"

/**
 * Sentry settings for this app (ADR-031), shared by the browser, Node and
 * edge runtimes. NEXT_PUBLIC_* values are baked in at build time (Docker
 * build args); without a DSN Sentry stays off.
 */
export const SENTRY_OPTIONS = sentryOptions({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
})
