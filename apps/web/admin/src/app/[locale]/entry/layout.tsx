import { UserRole } from "@hawaleak/types"
import { AppShell } from "@/components/layout/AppShell"
import { requireRole } from "@/lib/auth/session"

export default async function EntryLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole(UserRole.ADMIN, UserRole.DATA_ENTRY)
  return <AppShell session={session}>{children}</AppShell>
}
