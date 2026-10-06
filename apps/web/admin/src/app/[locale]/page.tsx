import { getLocale } from "next-intl/server"
import { auth } from "@/auth"
import { redirect } from "@/i18n/navigation"
import { homeFor } from "@/lib/auth/roles"

export default async function AdminRootPage() {
  const session = await auth()
  const locale = await getLocale()
  redirect({ href: session ? homeFor(session.user.role) : "/login", locale })
}
