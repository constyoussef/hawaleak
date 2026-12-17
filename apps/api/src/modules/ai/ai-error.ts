import { HttpException } from '@nestjs/common'

/** An error body clients can switch on: the Nest shape plus `code`. */
export function aiError(status: number, code: string, message: string) {
  return new HttpException(
    { statusCode: status, message, error: httpName(status), code },
    status,
  )
}

function httpName(status: number): string {
  switch (status) {
    case 400:
      return 'Bad Request'
    case 401:
      return 'Unauthorized'
    case 403:
      return 'Forbidden'
    case 404:
      return 'Not Found'
    case 409:
      return 'Conflict'
    case 410:
      return 'Gone'
    case 429:
      return 'Too Many Requests'
    case 500:
      return 'Internal Server Error'
    case 501:
      return 'Not Implemented'
    case 503:
      return 'Service Unavailable'
    default:
      return 'Error'
  }
}

export const aiNotImplemented = () =>
  aiError(
    501,
    'AI_NOT_IMPLEMENTED',
    'This part of the assistant is not built yet',
  )

export const aiUnavailable = () => {
  const e = aiError(
    503,
    'AI_UNAVAILABLE',
    'The assistant is not available right now',
  )
  ;(e as HttpException & { retryAfter?: string }).retryAfter = '5'
  return e
}

/**
 * Codes FastAPI may answer that the app may see, with the statuses they may
 * come with. Anything else is never forwarded (README error codes).
 */
const PASS_THROUGH: Readonly<Record<string, readonly number[]>> = {
  AI_CONVERSATION_NOT_FOUND: [404],
  AI_RUN_NOT_FOUND: [404],
  AI_RUN_ACTIVE: [409],
  AI_IDEMPOTENCY_CONFLICT: [409],
  AI_RUN_NOT_CANCELLABLE: [409],
  AI_TOO_MANY_ACTIVE_RUNS: [429],
  AI_RATE_LIMITED: [429],
  AI_BUDGET_EXCEEDED: [429],
  AI_CURSOR_EXPIRED: [410],
  AI_CURSOR_INVALID: [400],
}

export interface UpstreamFailure {
  /** The error to throw to the app. */
  error: HttpException
  /** Set for failures that say the AI service itself is unhealthy (the circuit breaker counts them). */
  unhealthy: boolean
  /** Why, for the log. Never shown to the app. */
  logReason: string
}

/** Reads FastAPI's `{ code, message }` envelope; anything unreadable gives `{}`. */
export function readUpstreamBody(text: string): {
  code?: string
  message?: string
} {
  try {
    const v: unknown = JSON.parse(text)
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      return {
        code: typeof o.code === 'string' ? o.code : undefined,
        message: typeof o.message === 'string' ? o.message : undefined,
      }
    }
  } catch {
    /* not JSON */
  }
  return {}
}

/**
 * Maps a non-2xx FastAPI answer to the error the app gets
 * (nestjs-api-specification.md section 9). The body is never forwarded as-is:
 * NestJS builds `{ statusCode, message, error, code }` itself, and only for
 * a code in the README table.
 */
export function mapUpstreamError(
  status: number,
  bodyText: string,
  retryAfter?: string | null,
): UpstreamFailure {
  const { code, message } = readUpstreamBody(bodyText)
  if (code && PASS_THROUGH[code]?.includes(status)) {
    const e = aiError(status, code, message ?? code)
    if (retryAfter)
      (e as HttpException & { retryAfter?: string }).retryAfter = retryAfter
    return { error: e, unhealthy: false, logReason: `${status} ${code}` }
  }
  // 401/403 (assertion refused), 400/422 (contract disagreement), 5xx and anything else:
  // the user sees "unavailable"; operators see the real reason in the log.
  return {
    error: aiUnavailable(),
    unhealthy: status >= 500,
    logReason: `${status}${code ? ` ${code}` : ''}`,
  }
}

/** Retry-After carried by a mapped error, if any. */
export const retryAfterOf = (e: unknown): string | undefined =>
  (e as { retryAfter?: string } | undefined)?.retryAfter
