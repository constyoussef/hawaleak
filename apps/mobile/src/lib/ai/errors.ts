import type { AiClientError, RunFailReason } from './types'

/** What the screen shows for a failure that happens outside the stream (expo-workspace-integration.md section 16). */
export interface AiFailure {
  /** `ai.error.*` wire key (resolved by `aiKey`). */
  errorKey: string
  retryable: boolean
  /** The user must sign in again. */
  signIn?: boolean
  /** Seconds to wait before sending again (429). */
  retryAfterS?: number | null
}

/** Mirror of the server's reason -> error key table (services/ai/app/contracts/events.py), for runs recovered from run status. */
const REASON_KEY: Record<string, { key: string; retryable: boolean }> = {
  cancelled: { key: 'ai.error.cancelled', retryable: false },
  deadline_exceeded: { key: 'ai.error.tooSlow', retryable: true },
  tool_limit: { key: 'ai.error.tooComplex', retryable: true },
  iteration_limit: { key: 'ai.error.tooComplex', retryable: true },
  token_budget: { key: 'ai.error.limitReached', retryable: false },
  cost_budget: { key: 'ai.error.limitReached', retryable: false },
  provider_unavailable: { key: 'ai.error.providerDown', retryable: true },
  provider_error: { key: 'ai.error.providerDown', retryable: true },
  tools_unavailable: { key: 'ai.error.searchDown', retryable: true },
  interrupted: { key: 'ai.error.interrupted', retryable: true },
  service_restart: { key: 'ai.error.interrupted', retryable: true },
  service_shutdown: { key: 'ai.error.interrupted', retryable: true },
}

export function failureForReason(reason: RunFailReason | string | null): {
  key: string
  retryable: boolean
} {
  return (
    (reason && REASON_KEY[reason]) || {
      key: 'ai.error.generic',
      retryable: true,
    }
  )
}

/** An HTTP or network failure -> the key and the retry rule. */
export function failureFromError(error: AiClientError): AiFailure {
  const { status, code, retryAfterS } = error
  if (status === 0) return { errorKey: 'ai.error.offline', retryable: true }
  switch (code) {
    case 'AI_AUDIENCE_NOT_ALLOWED':
      return { errorKey: 'ai.error.notAllowed', retryable: false }
    case 'AI_CONVERSATION_NOT_FOUND':
    case 'AI_RUN_NOT_FOUND':
      return { errorKey: 'ai.error.conversationGone', retryable: false }
    case 'AI_RUN_ACTIVE':
      return { errorKey: 'ai.error.runActive', retryable: false }
    case 'AI_TOO_MANY_ACTIVE_RUNS':
      return { errorKey: 'ai.error.tooManyRuns', retryable: true }
    case 'AI_RATE_LIMITED':
      return { errorKey: 'ai.error.rateLimited', retryable: true, retryAfterS }
    case 'AI_BUDGET_EXCEEDED':
      return { errorKey: 'ai.error.dailyLimit', retryable: false }
    case 'AI_LOCATION_INVALID':
      return { errorKey: 'ai.error.locationInvalid', retryable: false }
    case 'AI_UNAVAILABLE':
      return { errorKey: 'ai.error.unavailable', retryable: true }
    default:
      break
  }
  if (status === 401)
    return { errorKey: 'ai.error.generic', retryable: false, signIn: true }
  if (status === 404)
    return { errorKey: 'ai.error.unavailable', retryable: false } // flag off: no code
  if (status === 429)
    return { errorKey: 'ai.error.rateLimited', retryable: true, retryAfterS }
  if (status === 503)
    return { errorKey: 'ai.error.unavailable', retryable: true }
  return { errorKey: 'ai.error.generic', retryable: true }
}

/** An axios error (REST calls) -> the same shape the stream client reports. */
export function clientErrorFromAxios(err: unknown): AiClientError {
  const res = (
    err as {
      response?: {
        status?: number
        data?: { code?: unknown }
        headers?: Record<string, unknown>
      }
    } | null
  )?.response
  if (!res) return { status: 0, code: null, retryAfterS: null }
  const code = typeof res.data?.code === 'string' ? res.data.code : null
  const after = Number(res.headers?.['retry-after'])
  return {
    status: res.status ?? 0,
    code,
    retryAfterS: Number.isFinite(after) ? after : null,
  }
}
