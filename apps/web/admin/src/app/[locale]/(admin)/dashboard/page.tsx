import { CheckCircle2, ClipboardList, MapPin, Radio, Users } from "lucide-react"
import { getTranslations } from "next-intl/server"
import type { PaginatedResponse, User } from "@hawaleak/types"
import { Link } from "@/i18n/navigation"
import { StatCard } from "@/components/ui/StatCard"
import { apiFetch } from "@/lib/api"
import type { EntryStats } from "@/lib/types/places"

export default async function AdminDashboardPage() {
  const t = await getTranslations("admin.dashboard")
  const [stats, users] = await Promise.all([
    apiFetch<EntryStats>("/places/stats"),
    apiFetch<PaginatedResponse<User>>("/users?pageSize=1"),
  ])
  const progress = stats.total ? Math.round((stats.complete / stats.total) * 100) : 0

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t("totalUsers")} value={users.total} icon={Users} />
        <StatCard label={t("totalPlaces")} value={stats.total} icon={MapPin} />
        <StatCard label={t("completePlaces")} value={stats.complete} icon={CheckCircle2} tone="text-emerald-500" toneBg="bg-emerald-500/10" />
        {/* Crowd-report endpoints don't exist yet. */}
        <StatCard label={t("crowdReports")} value={t("soon")} icon={Radio} tone="text-muted-foreground" toneBg="bg-muted" />
      </div>

      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-foreground">{t("entryProgress")}</h3>
          <span className="text-sm font-semibold text-foreground">{progress}%</span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${progress}%` }} />
        </div>
        <Link href="/entry" className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline">
          <ClipboardList size={14} />
          {t("goToEntry")}
        </Link>
      </div>
    </div>
  )
}
