import createMiddleware from "next-intl/middleware"
import { NextResponse, type NextRequest } from "next/server"
import { auth } from "./auth"
import { routing } from "./i18n/routing"
import { forwardSessionCookie, runInProxy } from "./lib/auth/proxy-scope"
import { DATA_ENTRY_SECTIONS, homeFor } from "./lib/auth/roles"

const intl = createMiddleware(routing)

/**
 * UX-level gating only: unauthenticated users go to login, DATA_ENTRY is
 * kept inside /entry. The real authorization boundary is requireRole() in
 * each section layout plus the API's own role guards.
 */
const gate = auth((req) => {
  const [, locale, section] = req.nextUrl.pathname.split("/")

  // No locale prefix yet — let next-intl add it, then we run again.
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    return intl(req)
  }

  const session = req.auth
  const go = (path: string) =>
    NextResponse.redirect(new URL(`/${locale}${path}`, req.nextUrl))

  if (section === "login") {
    return session ? go(homeFor(session.user.role)) : intl(req)
  }
  if (!session) return go("/login")
  if (
    session.user.role !== "ADMIN" &&
    !DATA_ENTRY_SECTIONS.includes(section ?? "")
  ) {
    return go(homeFor(session.user.role))
  }
  return intl(req)
})

/** Runs the gate where the API token may be refreshed (P1.2). */
export default async function proxy(req: NextRequest) {
  // The gate ignores its route context; NextAuth's type requires one.
  const res = await runInProxy(() => gate(req, { params: Promise.resolve({}) }))
  return res ? forwardSessionCookie(res) : res
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
}
