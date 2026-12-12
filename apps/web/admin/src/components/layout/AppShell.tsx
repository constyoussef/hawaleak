import type { Session } from "next-auth"
import { UserRole } from "@hawaleak/types"
import { getReviewCounts } from "@/lib/reviews"
import { ridersEnabled } from "@/lib/delivery"
import { getDisputedCount } from "@/lib/transfers"
import { AdminShell } from "./AdminShell"

export async function AppShell({ session, children }: { session: Session; children: React.ReactNode }) {
  // Open reviews and disputed transfers for the nav badges; ADMIN only, and a failure just hides them.
  const isAdmin = session.user.role === UserRole.ADMIN
  const [counts, disputed, ridersOn] = await Promise.all([
    isAdmin ? getReviewCounts() : null,
    isAdmin ? getDisputedCount() : 0,
    isAdmin ? ridersEnabled() : false,
  ])
  return (
    <AdminShell
      email={session.user.email}
      role={session.user.role}
      reviewsOpen={counts ? counts.claims + counts.drafts : 0}
      transfersOpen={disputed}
      ridersOn={ridersOn}
    >
      {children}
    </AdminShell>
  )
}
