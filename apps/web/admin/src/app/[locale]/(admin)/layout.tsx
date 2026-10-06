import { UserRole } from '@hawaleak/types'
import { AppShell } from '@/components/layout/AppShell'
import { requireRole } from '@/lib/auth/session'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await requireRole(UserRole.ADMIN)
  return <AppShell session={session}>{children}</AppShell>
}
