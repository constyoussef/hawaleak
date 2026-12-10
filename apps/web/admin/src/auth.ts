import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { STAFF_ROLES, type StaffRole } from "@/lib/auth/roles"
import {
  SIGN_IN_HEADERS,
  needsRefresh,
  refreshTokens,
  tokensFrom,
  type ApiTokens,
} from "@/lib/auth/tokens"
import { inProxy } from "@/lib/auth/proxy-scope"
import { mfaFailure, type MfaFailure } from "@/lib/auth/mfa-errors"
import type { MfaChallenge } from "@hawaleak/types"

/** Distinct from bad credentials so the login page can say the API is down. */
export class ApiUnreachable extends CredentialsSignin {
  code = "api_unreachable"
}

/**
 * The password was right and the account has two-step sign-in (P1.6): the
 * login action asks for a code. The challenge token stays off the error's
 * message, which Auth.js logs.
 */
export class MfaRequired extends CredentialsSignin {
  code = "mfa_required"
  constructor(readonly challenge: MfaChallenge) {
    super()
  }
}

/** The code step failed: wrong code, expired step, locked. */
export class MfaRejected extends CredentialsSignin {
  code = "mfa_rejected"
  constructor(readonly reason: MfaFailure) {
    super()
  }
}

type Credentials = Partial<Record<"email" | "password" | "mfaToken" | "code", unknown>>

/** POST /auth/login, or /auth/login/mfa for the code step. */
async function signInRequest(credentials: Credentials) {
  const codeStep = typeof credentials.mfaToken === "string" && typeof credentials.code === "string"
  const res = await fetch(`${process.env.API_URL}/auth/login${codeStep ? "/mfa" : ""}`, {
    method: "POST",
    headers: SIGN_IN_HEADERS,
    body: JSON.stringify(
      codeStep
        ? { mfaToken: credentials.mfaToken, code: credentials.code }
        : { email: credentials.email, password: credentials.password },
    ),
    cache: "no-store",
  }).catch(() => null)
  if (!res) throw new ApiUnreachable()
  if (!res.ok) throw codeStep ? new MfaRejected(await mfaFailure(res)) : new CredentialsSignin()
  const { data } = await res.json()
  if (!codeStep && typeof data?.mfa === "string") throw new MfaRequired(data as MfaChallenge)
  return data
}

declare module "next-auth" {
  interface User extends ApiTokens {
    role: StaffRole
  }
  interface Session {
    user: { id: string; email: string; role: StaffRole }
  }
}

declare module "@auth/core/jwt" {
  /** API tokens live only in the encrypted session cookie — never copied
   *  onto the session object, so they never reach the browser. */
  interface JWT extends ApiTokens {
    uid: string
    role: StaffRole
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, mfaToken: {}, code: {} },
      async authorize(credentials) {
        const data = await signInRequest(credentials ?? {})
        if (!STAFF_ROLES.includes(data?.user?.role)) throw new CredentialsSignin()

        return {
          id: data.user.id,
          email: data.user.email,
          role: data.user.role,
          ...tokensFrom(data),
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id as string
        token.role = user.role
        token.accessToken = user.accessToken
        token.refreshToken = user.refreshToken
        token.accessTokenExpiresAt = user.accessTokenExpiresAt
        return token
      }
      // Only the proxy refreshes: it runs first on every page request and can
      // write the cookie (see proxy-scope.ts). Sessions from before P1.2 have
      // no refresh token and simply expire.
      if (!inProxy() || !needsRefresh(token)) return token
      const next = await refreshTokens(token.refreshToken!)
      if (next === "over") return null // revoked or expired: sign in again
      if (next === "unreachable") return token
      return { ...token, ...next }
    },
    session({ session, token }) {
      session.user.id = token.uid
      session.user.role = token.role
      return session
    },
  },
  pages: { signIn: "/login" },
})
