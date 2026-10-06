import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { STAFF_ROLES, type StaffRole } from "@/lib/auth/roles"

/** Distinct from bad credentials so the login page can say the API is down. */
export class ApiUnreachable extends CredentialsSignin {
  code = "api_unreachable"
}

declare module "next-auth" {
  interface User {
    role: StaffRole
    accessToken: string
  }
  interface Session {
    user: { id: string; email: string; role: StaffRole }
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    uid: string
    role: StaffRole
    /** API bearer token. Lives only in the encrypted session cookie — never
     *  copied onto the session object, so it never reaches the browser. */
    accessToken: string
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const res = await fetch(`${process.env.API_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: credentials?.email,
            password: credentials?.password,
          }),
          cache: "no-store",
        }).catch(() => null)
        if (!res) throw new ApiUnreachable()
        if (!res.ok) throw new CredentialsSignin()

        const { data } = await res.json()
        if (!STAFF_ROLES.includes(data?.user?.role)) throw new CredentialsSignin()

        return {
          id: data.user.id,
          email: data.user.email,
          role: data.user.role,
          accessToken: data.accessToken,
        }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id as string
        token.role = user.role
        token.accessToken = user.accessToken
      }
      return token
    },
    session({ session, token }) {
      session.user.id = token.uid
      session.user.role = token.role
      return session
    },
  },
  pages: { signIn: "/login" },
})
