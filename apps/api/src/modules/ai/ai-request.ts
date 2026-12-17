import type { JwtPayload } from '../auth/jwt-payload'
import type { GatewayRequest } from './ai-gateway.service'
import { requestIdOf } from './ai-request-id'

/** The parts of an Express request the AI controllers read. */
export interface AiReq {
  user: JwtPayload
  headers: Record<string, string | string[] | undefined>
  aiRequestId?: string
}

const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v

export const header = (req: AiReq, name: string): string | undefined =>
  first(req.headers[name.toLowerCase()])?.trim() || undefined

/** The preferred locale if given, else the first language of `Accept-Language` when it is `ar` or `en`, else `ar`. */
export function localeOf(req: AiReq, preferred?: 'ar' | 'en'): 'ar' | 'en' {
  if (preferred) return preferred
  const lang = header(req, 'accept-language')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
    .slice(0, 2)
  return lang === 'en' ? 'en' : 'ar'
}

/** Base of every gateway call: who, which locale, which request, and the headers that are always forwarded. */
export function gatewayBase(
  req: AiReq,
  preferredLocale?: 'ar' | 'en',
  forward: readonly string[] = [],
): Pick<GatewayRequest, 'user' | 'locale' | 'requestId' | 'headers'> {
  const headers: Record<string, string | undefined> = {
    traceparent: header(req, 'traceparent'),
  }
  for (const name of forward) headers[name] = header(req, name)
  return {
    user: { sub: req.user.sub, sid: req.user.sid },
    locale: localeOf(req, preferredLocale),
    requestId: requestIdOf(req),
    headers,
  }
}
