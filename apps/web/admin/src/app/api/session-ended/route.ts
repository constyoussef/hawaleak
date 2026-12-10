import { NextResponse, type NextRequest } from "next/server"
import { signOut } from "@/auth"

/**
 * The API refused this admin's token (session revoked, account disabled or
 * demoted): clear the NextAuth session and go to sign-in (P1.2). apiFetch
 * redirects here on a 401. Same-site only, so another site can't sign an
 * admin out with a link.
 */
export async function GET(req: NextRequest) {
  if (req.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.redirect(new URL("/", req.url))
  }
  // The proxy adds the locale to /login.
  await signOut({ redirectTo: "/login" })
}
