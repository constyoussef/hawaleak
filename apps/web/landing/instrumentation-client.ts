import * as Sentry from "@sentry/nextjs"
import { SENTRY_OPTIONS } from "@/lib/sentry"

// Browser errors.
Sentry.init(SENTRY_OPTIONS)
