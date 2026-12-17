import { randomUUID } from 'crypto'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface ReqLike {
  headers: Record<string, string | string[] | undefined>
  aiRequestId?: string
}

/**
 * The request id of an AI call: an incoming `X-Request-Id` is kept only if
 * it is a uuid, otherwise a new one is generated. Computed once per request
 * and remembered on it. Scoped to the `ai` module for now.
 */
export function requestIdOf(req: ReqLike): string {
  if (req.aiRequestId) return req.aiRequestId
  const raw = req.headers['x-request-id']
  const incoming = Array.isArray(raw) ? raw[0] : raw
  req.aiRequestId =
    incoming && UUID.test(incoming) ? incoming.toLowerCase() : randomUUID()
  return req.aiRequestId
}
