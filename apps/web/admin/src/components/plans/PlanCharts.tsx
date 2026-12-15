import { useTranslations } from "next-intl"
import { Card, CardContent } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { PLAN_STATUSES, percentDone, type StatusCounts } from "@/lib/plans/plans-status"
import { STATUS_VIEW } from "./status"

export interface ChartRow {
  id: string
  label: string
  counts: StatusCounts
}

/** Status colour key, shared by both charts. */
export function StatusLegend({ counts }: { counts?: StatusCounts }) {
  const t = useTranslations("admin.plans.status")
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-2">
      {PLAN_STATUSES.map((s) => {
        const { icon: Icon, bg } = STATUS_VIEW[s]
        return (
          <li key={s} className="inline-flex items-center gap-2">
            <span aria-hidden className={cn("size-3 rounded-xs", bg)} />
            <Icon aria-hidden className="size-4" />
            {t(s)}
            {counts ? <span className="font-semibold tabular-nums text-ink">{counts[s]}</span> : null}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Horizontal stacked bars, one per phase. Plain CSS: segment widths are the
 * share of that row's items, and flex lays them out from the reading start
 * (right in Arabic), so no RTL special-casing is needed.
 */
export function ProgressBars({ rows }: { rows: ChartRow[] }) {
  const t = useTranslations("admin.plans")
  return (
    <Card>
      <CardContent className="space-y-5">
        <div>
          <h2 className="text-base font-bold text-ink">{t("barsTitle")}</h2>
          <p className="mt-1 text-sm text-ink-2">{t("barsHint")}</p>
        </div>
        <StatusLegend />
        <ul className="space-y-4">
          {rows.map((row) => {
            const summary = PLAN_STATUSES.filter((s) => row.counts[s] > 0)
              .map((s) => `${t(`status.${s}`)}: ${row.counts[s]}`)
              .join(", ")
            return (
              <li key={row.id}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span dir="rtl" lang="ar" className="min-w-0 font-semibold text-ink">
                    {row.label}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-2">
                    {t("doneOfTotal", { done: row.counts.done, total: row.counts.total })} · {percentDone(row.counts)}%
                  </span>
                </div>
                <div role="img" aria-label={`${row.label}. ${summary}`} className="flex h-6 gap-0.5 overflow-hidden rounded-sm bg-surface-2">
                  {PLAN_STATUSES.filter((s) => row.counts[s] > 0).map((s) => (
                    <div
                      key={s}
                      title={`${t(`status.${s}`)}: ${row.counts[s]}`}
                      className={cn("flex items-center justify-center text-xs font-bold tabular-nums text-surface", STATUS_VIEW[s].bg)}
                      style={{ width: `${(row.counts[s] / row.counts.total) * 100}%` }}
                    >
                      {row.counts[s]}
                    </div>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}

const RADIUS = 52
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Ring of overall status, plain SVG; the percentage done sits in the middle. */
export function StatusDonut({ counts }: { counts: StatusCounts }) {
  const t = useTranslations("admin.plans")
  const gap = 2
  const shown = PLAN_STATUSES.filter((s) => counts[s] > 0)
  const lengths = shown.map((s) => (counts[s] / counts.total) * CIRCUMFERENCE)
  const arcs = shown.map((s, i) => ({
    status: s,
    length: Math.max(lengths[i] - gap, 0.5),
    offset: lengths.slice(0, i).reduce((sum, l) => sum + l, 0),
  }))
  const pct = percentDone(counts)
  return (
    <Card>
      <CardContent className="space-y-5">
        <h2 className="text-base font-bold text-ink">{t("donutTitle")}</h2>
        <div className="flex justify-center">
          <svg
            viewBox="0 0 140 140"
            className="size-48"
            role="img"
            aria-label={t("donutLabel", { pct, done: counts.done, total: counts.total })}
          >
            <circle cx="70" cy="70" r={RADIUS} fill="none" strokeWidth="16" className="stroke-surface-2" />
            <g transform="rotate(-90 70 70)">
              {arcs.map((a) => (
                <circle
                  key={a.status}
                  cx="70"
                  cy="70"
                  r={RADIUS}
                  fill="none"
                  strokeWidth="16"
                  strokeDasharray={`${a.length} ${CIRCUMFERENCE - a.length}`}
                  strokeDashoffset={-a.offset}
                  className={STATUS_VIEW[a.status].stroke}
                />
              ))}
            </g>
            <text x="70" y="70" textAnchor="middle" dominantBaseline="central" className="fill-ink text-[26px] font-bold">
              {pct}%
            </text>
          </svg>
        </div>
        <StatusLegend counts={counts} />
      </CardContent>
    </Card>
  )
}
