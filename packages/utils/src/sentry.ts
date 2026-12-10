import { scrubEvent } from "./scrub"

/**
 * Shared Sentry settings for the API, admin and website (ADR-031), as a
 * plain object so this package needs no Sentry dependency. Errors only
 * (no tracing), the minimum data collected, every event and breadcrumb
 * scrubbed. Without a DSN the SDK stays off (local dev, tests, CI).
 *
 * Callers pass the values in: Next inlines `process.env.NEXT_PUBLIC_*`
 * only when written out literally.
 */
export function sentryOptions(input: {
  dsn?: string
  environment?: string
  release?: string
}) {
  const dsn = input.dsn?.trim() || undefined
  return {
    dsn,
    enabled: !!dsn,
    environment: input.environment?.trim() || "development",
    release: input.release?.trim() || undefined,
    tracesSampleRate: 0,
    // No user info, cookies, bodies, DB values or stack-frame variables
    // (they can hold passwords and phone numbers). Headers and query
    // strings stay, after scrubbing.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [] as never[],
      databaseQueryData: false,
      stackFrameVariables: false,
      queues: false,
    },
    beforeSend: <E>(event: E): E => scrubEvent(event),
    beforeBreadcrumb: <B>(crumb: B): B => scrubEvent(crumb),
  }
}
