import type { Session } from "next-auth"
import { UserRole } from "@hawaleak/types"
import { getReviewCounts } from "@/lib/reviews"
import { AdminShell } from "./AdminShell"

export async function AppShell({ session, children }: { session: Session; children: React.ReactNode }) {
  // Open reviews for the nav badge; ADMIN only, and a failure just hides it.
  const counts = session.user.role === UserRole.ADMIN ? await getReviewCounts() : null
  return (
    <AdminShell email={session.user.email} role={session.user.role} reviewsOpen={counts ? counts.claims + counts.drafts : 0}>
      {children}
    </AdminShell>
  )
}
