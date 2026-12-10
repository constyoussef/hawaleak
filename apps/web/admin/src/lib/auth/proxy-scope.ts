import { AsyncLocalStorage } from "node:async_hooks"
import { NextResponse } from "next/server"

/**
 * API tokens are refreshed only while the proxy runs (P1.2). The proxy runs
 * first on every page request and server action and can write the session
 * cookie; server components can't, so a refresh there would spend the
 * refresh token and lose the new one.
 */
const scope = new AsyncLocalStorage<true>()

export const inProxy = () => scope.getStore() === true

export const runInProxy = <T>(fn: () => T): T => scope.run(true, fn)

/**
 * NextAuth appends a refreshed session cookie as a raw Set-Cookie header,
 * which only reaches the browser. Re-setting it through NextResponse also
 * hands it to `cookies()` in this same request, so the page renders with
 * the new API token.
 */
export function forwardSessionCookie(res: Response): Response {
  const out = new NextResponse(res.body, res)
  const session = out.cookies.getAll().filter((c) => c.name.includes("session-token"))
  for (const cookie of session) out.cookies.set(cookie)
  return session.length ? out : res
}
