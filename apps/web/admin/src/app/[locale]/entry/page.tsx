import { AlertTriangle, CheckCircle2, Clock, MapPin } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { PlacesTable } from "@/components/places/PlacesTable"
import { StatCard } from "@/components/ui/StatCard"
import { apiFetch } from "@/lib/api"
import type { EntryStats, PlacesPage } from "@/lib/types/places"

export default async function EntryOverviewPage() {
  const t = await getTranslations("entry.overview")
  const [stats, recent] = await Promise.all([
    apiFetch<EntryStats>("/places/stats"),
    apiFetch<PlacesPage>("/places?pageSize=10"),
  ])

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t("total")} value={stats.total} icon={MapPin} />
        <StatCard label={t("complete")} value={stats.complete} icon={CheckCircle2} tone="text-emerald-500" toneBg="bg-emerald-500/10" />
        <StatCard label={t("inProgress")} value={stats.inProgress} icon={Clock} tone="text-amber-500" toneBg="bg-amber-500/10" />
        <StatCard label={t("needsReview")} value={stats.needsReview} icon={AlertTriangle} tone="text-rose-500" toneBg="bg-rose-500/10" />
      </div>

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-foreground">{t("recent")}</h3>
            <p className="text-xs text-muted-foreground">{t("recentSub")}</p>
          </div>
          <Link href="/entry/places" className="text-xs font-semibold text-primary hover:underline">
            {t("viewAll")}
          </Link>
        </div>

        {recent.items.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <p className="text-sm">{t("empty")}</p>
            <Link
              href="/entry/places/new"
              className="inline-block mt-3 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium"
            >
              {t("addFirst")}
            </Link>
          </div>
        ) : (
          <PlacesTable places={recent.items} lastColumn="date" />
        )}
      </div>
    </div>
  )
}
