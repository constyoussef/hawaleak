import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, MapPin, Plus } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Button, EmptyState, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { PlacesTable } from "@/components/places/PlacesTable"
import { StatCard } from "@/components/ui/StatCard"
import { apiFetch } from "@/lib/api"
import type { EntryStats, PlacesPage } from "@/lib/types/places"

export default async function EntryOverviewPage() {
  const t = await getTranslations("entry.overview")
  const tNav = await getTranslations("nav")
  const [stats, recent] = await Promise.all([
    apiFetch<EntryStats>("/places/stats"),
    apiFetch<PlacesPage>("/places?pageSize=10"),
  ])

  return (
    <div className="space-y-8">
      <PageHeader title={tNav("entryOverview")} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("total")} value={stats.total} icon={MapPin} />
        <StatCard label={t("complete")} value={stats.complete} icon={CheckCircle2} tone="success" />
        <StatCard label={t("inProgress")} value={stats.inProgress} icon={Clock} tone="warning" />
        <StatCard label={t("needsReview")} value={stats.needsReview} icon={AlertTriangle} tone="danger" />
      </div>

      <section aria-labelledby="recent-title" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="recent-title" className="text-lg font-bold text-ink">{t("recent")}</h2>
            <p className="text-sm text-ink-2">{t("recentSub")}</p>
          </div>
          {recent.items.length > 0 && (
            <Button asChild variant="link" size="sm">
              <Link href="/entry/places">
                {t("viewAll")}
                <ArrowLeft aria-hidden className="ltr:rotate-180" />
              </Link>
            </Button>
          )}
        </div>

        {recent.items.length === 0 ? (
          <EmptyState
            icon={<MapPin />}
            title={t("empty")}
            action={
              <Button asChild>
                <Link href="/entry/places/new">
                  <Plus aria-hidden />
                  {t("addFirst")}
                </Link>
              </Button>
            }
          />
        ) : (
          <PlacesTable places={recent.items} lastColumn="date" />
        )}
      </section>
    </div>
  )
}
