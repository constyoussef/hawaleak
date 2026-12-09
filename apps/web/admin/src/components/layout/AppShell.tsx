import type { Session } from "next-auth"
import { AdminShell } from "./AdminShell"

export function AppShell({ session, children }: { session: Session; children: React.ReactNode }) {
  return (
    <AdminShell email={session.user.email} role={session.user.role}>
      {children}
    </AdminShell>
  )
}
