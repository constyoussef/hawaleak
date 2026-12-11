/**
 * Strips personal data and secrets from an error report before it leaves
 * the server or browser (ADR-031: third parties see error data, so scrub
 * it). Used as Sentry's `beforeSend` in the API, admin and website; it
 * takes and returns a plain object so this package needs no Sentry types.
 *
 * - Values under sensitive keys (passwords, claim codes, tokens, auth
 *   headers, cookies, phone/WhatsApp fields, usage install IDs and search
 *   words, ADR-049) become "[Filtered]".
 * - Inside any string, "password=…", "code=…", "token: …" and the like
 *   keep the key and lose the value.
 * - Phone numbers inside any string (messages, URLs, breadcrumbs) become
 *   "[phone]": Egyptian mobiles in Latin digits with or without the +20
 *   prefix, and any run of 10+ Arabic-Indic digits.
 * - `user` keeps only its id (no email, IP or username).
 */

export const FILTERED = "[Filtered]"
export const PHONE = "[phone]"

const SENSITIVE_KEY =
  /password|passcode|secret|token|authorization|cookie|^code$|claim_?code|^otp$|phone|whatsapp|api[-_]?key|^dsn$|install_?id|^(query|words)$/i

const EGYPT_MOBILE =
  /(?<![\d+])(?:\+|00)?(?:20)?0?1[0125][\s-]?\d{4}[\s-]?\d{4}(?!\d)/g
const ARABIC_DIGIT_RUN = /[+٠-٩][٠-٩\s-]{9,}[٠-٩]/g

// "password=…", "?code=…", "token: …" inside free text and URLs.
const INLINE_SECRET =
  /\b(password|passcode|secret|[a-z_]*token|code|claim_?code|otp|api[-_]?key)(["']?\s*[=:]\s*["']?)([^\s&"',;]+)/gi

const MAX_DEPTH = 12

export function scrubString(value: string): string {
  return value
    .replace(INLINE_SECRET, (_m, key: string, sep: string) => `${key}${sep}${FILTERED}`)
    .replace(EGYPT_MOBILE, PHONE)
    .replace(ARABIC_DIGIT_RUN, PHONE)
}

function walk(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (typeof value === "string") return scrubString(value)
  if (value === null || typeof value !== "object") return value
  if (depth > MAX_DEPTH || seen.has(value)) return value
  seen.add(value)
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = walk(value[i], depth + 1, seen)
    return value
  }
  const record = value as Record<string, unknown>
  for (const key of Object.keys(record)) {
    record[key] = SENSITIVE_KEY.test(key)
      ? record[key] == null
        ? record[key]
        : FILTERED
      : walk(record[key], depth + 1, seen)
  }
  return value
}

/** Scrubs the event in place and returns it (Sentry's beforeSend shape). */
export function scrubEvent<T>(event: T): T {
  if (!event || typeof event !== "object") return event
  const e = event as Record<string, unknown>
  const user = e.user as { id?: unknown } | undefined
  if (user && typeof user === "object") {
    e.user = user.id != null ? { id: user.id } : undefined
  }
  walk(e, 0, new WeakSet())
  return event
}
