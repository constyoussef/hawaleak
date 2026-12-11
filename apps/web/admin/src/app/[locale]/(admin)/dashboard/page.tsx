import { ArrowLeft, CheckCircle2, MapPin, Radio, Users } from "lucide-react"
import { getTranslations } from "next-intl/server"
import type { PaginatedResponse, User } from "@hawaleak/types"
import { Button, Card, CardContent, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { StatCard } from "@/components/ui/StatCard"
import { apiFetch } from "@/lib/api"
import { getPlanChecklist } from "@/lib/plan"
import type { EntryStats } from "@/lib/types/places"

export default async function AdminDashboardPage() {
  const t = await getTranslations("admin.dashboard")
  const [stats, users, plan] = await Promise.all([
    apiFetch<EntryStats>("/places/stats"),
    apiFetch<PaginatedResponse<User>>("/users?pageSize=1"),
    // A card only: the overview still loads if the checklist can't.
    getPlanChecklist().catch(() => null),
  ])
  const progress = stats.total ? Math.round((stats.complete / stats.total) * 100) : 0

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("totalUsers")} value={users.total} icon={Users} />
        <StatCard label={t("totalPlaces")} value={stats.total} icon={MapPin} tone="info" />
        <StatCard label={t("completePlaces")} value={stats.complete} icon={CheckCircle2} tone="success" />
        {/* Crowd-report endpoints don't exist yet: say so, don't show a number. */}
        <StatCard label={t("crowdReports")} value={t("soon")} icon={Radio} tone="neutral" placeholder />
      </div>

      {plan && (
        <Card className="mt-6">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">{t("plan.title")}</h2>
              <p className="text-sm text-ink-2">
                {t("plan.summary", { left: plan.summary.total - plan.summary.done, overdue: plan.summary.overdue })}
              </p>
            </div>
            <Button asChild variant="link" size="sm">
              <Link href="/plans">
                {t("plan.open")}
                <ArrowLeft aria-hidden className="ltr:rotate-180" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardContent className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="progress-title" className="text-base font-bold text-ink">{t("entryProgress")}</h2>
            <span className="text-lg font-bold text-ink tabular-nums">{progress}%</span>
          </div>
          <div
            role="progressbar"
            aria-labelledby="progress-title"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 overflow-hidden rounded-pill bg-surface-2"
          >
            <div className="h-full rounded-pill bg-open" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-sm text-ink-2">{t("progressDetail", { complete: stats.complete, total: stats.total })}</p>
          <Button asChild variant="link" size="sm">
            <Link href="/entry">
              {t("goToEntry")}
              <ArrowLeft aria-hidden className="ltr:rotate-180" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </>
  )
}
