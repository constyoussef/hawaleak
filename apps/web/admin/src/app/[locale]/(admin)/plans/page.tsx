import { CalendarClock, CheckCircle2, Gauge, ListChecks, PauseCircle } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import { Card, CardContent, PageHeader, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { PlanChecklist } from "@/components/plans/PlanChecklist"
import { ApiError } from "@/lib/api"
import { getPlanChecklist } from "@/lib/plan"
import { PlanStatusBadge } from "@/components/plans/PlanStatusBadge"
import { ProgressBars, StatusDonut, type ChartRow } from "@/components/plans/PlanCharts"
import { STATUS_VIEW } from "@/components/plans/status"
import { StatCard } from "@/components/ui/StatCard"
import {
  ALL_ITEMS,
  PLANS,
  REPO_PULL_URL,
  SNAPSHOT_DATE,
  countItems,
  itemsOf,
  percentDone,
} from "@/lib/plans/plans-status"

/** Every plan, what is done and what is not. Static snapshot: see plans-status.ts. */
export default async function PlansPage() {
  const [t, format, checklist] = await Promise.all([
    getTranslations("admin.plans"),
    getFormatter(),
    getPlanChecklist().then(
      (data) => ({ data }),
      (err: unknown) => {
        if (err instanceof ApiError) return { status: err.status }
        throw err
      },
    ),
  ])

  const totals = countItems(ALL_ITEMS)
  const rows: ChartRow[] = PLANS.flatMap((plan) =>
    plan.groups.map((g) => ({ id: `${plan.id}-${g.id}`, label: g.title, counts: countItems(g.items) })),
  )
  const held = PLANS.flatMap((p) => itemsOf(p).filter((i) => i.status === "held"))
  const InReview = STATUS_VIEW.in_review.icon
  const InProgress = STATUS_VIEW.in_progress.icon
  const NotStarted = STATUS_VIEW.not_started.icon

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <p className="inline-flex items-center gap-2 rounded-pill bg-surface-2 px-3 py-1.5 text-sm text-ink-2">
            <CalendarClock aria-hidden className="size-4" />
            {t("lastUpdated")}:
            <time dateTime={SNAPSHOT_DATE} className="font-semibold text-ink">
              {format.dateTime(new Date(`${SNAPSHOT_DATE}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}
            </time>
          </p>
        }
      />

      {"data" in checklist ? (
        <PlanChecklist data={checklist.data} />
      ) : (
        <InlineAlert className="mb-8">{checklist.status === 403 ? t("checklist.forbidden") : t("checklist.loadError")}</InlineAlert>
      )}

      <p className="-mt-3 mb-6 text-sm text-ink-3">{t("snapshotNote")}</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("tiles.total")} value={totals.total} icon={ListChecks} tone="brand" />
        <StatCard label={t("status.done")} value={totals.done} icon={CheckCircle2} tone="success" />
        <StatCard label={t("status.in_review")} value={totals.in_review} icon={InReview} tone="info" />
        <StatCard label={t("status.in_progress")} value={totals.in_progress} icon={InProgress} tone="warning" />
        <StatCard label={t("status.held")} value={totals.held} icon={PauseCircle} tone="danger" />
        <StatCard label={t("status.not_started")} value={totals.not_started} icon={NotStarted} tone="neutral" />
        <StatCard label={t("tiles.overall")} value={`${percentDone(totals)}%`} icon={Gauge} tone="success" className="sm:col-span-2" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ProgressBars rows={rows} />
        </div>
        <StatusDonut counts={totals} />
      </div>

      {held.length > 0 ? (
        <Card className="mt-6 border-danger/40">
          <CardContent className="space-y-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <PauseCircle aria-hidden className="size-5 text-danger" />
              {t("heldTitle")}
            </h2>
            <ul className="space-y-4">
              {held.map((item) => (
                <li key={item.id} className="rounded-md bg-danger-soft p-4">
                  <p dir="rtl" lang="ar" className="font-semibold text-ink">
                    <span dir="ltr" className="me-2 inline-block">{item.id}</span>
                    {item.title}
                  </p>
                  <p dir="rtl" lang="ar" className="mt-1 text-sm leading-7 text-ink-2">
                    {item.heldReason}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-10 space-y-10">
        {PLANS.map((plan) => {
          const counts = countItems(itemsOf(plan))
          const pct = percentDone(counts)
          return (
            <section key={plan.id} aria-labelledby={`plan-${plan.id}`} className="space-y-4">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id={`plan-${plan.id}`} dir="rtl" lang="ar" className="text-xl font-bold text-ink">
                    {plan.title}
                  </h2>
                  <span className="text-sm font-semibold tabular-nums text-ink-2">
                    {t("doneOfTotal", { done: counts.done, total: counts.total })} · {pct}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-labelledby={`plan-${plan.id}`}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2 h-2 overflow-hidden rounded-pill bg-surface-2"
                >
                  <div className="h-full rounded-pill bg-open" style={{ width: `${pct}%` }} />
                </div>
                <p dir="rtl" lang="ar" className="mt-3 max-w-3xl text-[15px] leading-7 text-ink-2">
                  {plan.description}
                </p>
                {plan.note ? (
                  <p dir="rtl" lang="ar" className="mt-1 max-w-3xl text-sm leading-7 text-ink-3">
                    {plan.note}
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-ink-3">
                  {t("source")}: <code dir="ltr" className="rounded-xs bg-surface-2 px-1.5 py-0.5 text-xs">{plan.source}</code>
                </p>
              </div>

              {plan.groups.map((group) => (
                <div key={group.id} className="space-y-2">
                  {plan.groups.length > 1 ? (
                    <h3 dir="rtl" lang="ar" className="text-base font-semibold text-ink">
                      {group.title}
                    </h3>
                  ) : null}
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">{t("columns.part")}</TableHead>
                        <TableHead>{t("columns.what")}</TableHead>
                        <TableHead className="w-44">{t("columns.status")}</TableHead>
                        <TableHead className="w-28">{t("columns.pr")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="align-top font-semibold tabular-nums" dir="ltr">
                            <span className="block text-start">{item.id}</span>
                          </TableCell>
                          <TableCell className="align-top">
                            <div dir="rtl" lang="ar">
                              <p className="font-semibold text-ink">{item.title}</p>
                              <p className="mt-0.5 text-sm leading-7 text-ink-2">{item.description}</p>
                              {item.heldReason ? (
                                <p className="mt-2 rounded-sm bg-danger-soft px-3 py-2 text-sm leading-7 text-ink">
                                  <strong className="text-danger">{t("heldReason")}: </strong>
                                  {item.heldReason}
                                </p>
                              ) : null}
                              <p className="mt-1 text-xs leading-6 text-ink-3">
                                {t("evidence")}: {item.evidence}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="align-top">
                            <PlanStatusBadge status={item.status} />
                          </TableCell>
                          <TableCell className="align-top">
                            {item.prs?.length ? (
                              <ul className="flex flex-wrap gap-x-2 gap-y-1" dir="ltr">
                                {item.prs.map((n) => (
                                  <li key={n}>
                                    <a
                                      href={`${REPO_PULL_URL}/${n}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={t("openPr", { number: n })}
                                      className="font-semibold tabular-nums text-brand-text underline-offset-2 hover:underline"
                                    >
                                      #{n}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-ink-3">{t("noPr")}</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </>
  )
}
