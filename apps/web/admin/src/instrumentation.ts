import * as Sentry from "@sentry/nextjs"
import { SENTRY_OPTIONS } from "@/lib/sentry"

// Server and edge errors (Next calls register() once per runtime).
export function register() {
  Sentry.init(SENTRY_OPTIONS)
}

// Errors thrown while rendering server components, route handlers and
// server actions.
export const onRequestError = Sentry.captureRequestError
