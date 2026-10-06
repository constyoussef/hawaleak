import createMiddleware from "next-intl/middleware"
import { NextResponse } from "next/server"
import { auth } from "./auth"
import { routing } from "./i18n/routing"
import { DATA_ENTRY_SECTIONS, homeFor } from "./lib/auth/roles"

const intl = createMiddleware(routing)

/**
 * UX-level gating only: unauthenticated users go to login, DATA_ENTRY is
 * kept inside /entry. The real authorization boundary is requireRole() in
 * each section layout plus the API's own role guards.
 */
export default auth((req) => {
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

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
}
