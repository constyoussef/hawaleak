import 'server-only'
import { getToken } from 'next-auth/jwt'
import { cookies } from 'next/headers'
import { getLocale } from 'next-intl/server'
import { auth } from '@/auth'
import { redirect } from '@/i18n/navigation'
import { homeFor, type StaffRole } from './roles'

/**
 * Server-side authorization for a whole section. Call it at the top of a
 * section layout — the proxy redirect alone is not an authz boundary.
 */
export async function requireRole(...allowed: StaffRole[]) {
  const session = await auth()
  const locale = await getLocale()
  if (!session) return redirect({ href: '/login', locale })
  if (!allowed.includes(session.user.role)) {
    return redirect({ href: homeFor(session.user.role), locale })
  }
  return session
}

/** The API bearer token from the encrypted session cookie (server only). */
export async function getAccessToken(): Promise<string | null> {
  // `cookies()`, not the raw Cookie header: it includes a session cookie the
  // proxy refreshed on this same request (P1.2), so the token is current.
  const jar = await cookies()
  const cookie = jar
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ')
  const req = { headers: { cookie } }
  const secret = process.env.AUTH_SECRET
  // Cookie name differs between http (dev) and https (prod) — try both.
  for (const secureCookie of [true, false]) {
    const token = await getToken({ req, secret, secureCookie })
    if (token?.accessToken) return token.accessToken
  }
  return null
}
