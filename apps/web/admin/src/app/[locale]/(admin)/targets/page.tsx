import { Target } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import { TARGETS_PLACE_TYPES, TARGET_WEEK_DEFAULT, TARGET_WEEK_MAX, TARGET_WEEK_MIN, type TargetShare } from "@hawaleak/types"
import { Button, EmptyState, PageHeader } from "@hawaleak/ui"
import { TargetTile, type TargetState } from "@/components/targets/TargetTile"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { inputClass, selectClass } from "@/components/forms/fieldStyles"
import { ApiError } from "@/lib/api"
import { getAreas } from "@/lib/areas"
import { getPlanTargets } from "@/lib/targets"

const shareState = (s: TargetShare): TargetState => (s.percent === null ? "noData" : s.met ? "met" : "notMet")

/** The weekly target from the URL: a whole number clamped to 1..500, 30 when missing or not a number. */
const parseWeekTarget = (raw?: string): number => {
  const v = Math.floor(Number(raw))
  if (!raw || !Number.isFinite(v)) return TARGET_WEEK_DEFAULT
  return Math.min(TARGET_WEEK_MAX, Math.max(TARGET_WEEK_MIN, v))
}

/** The Week 13 review: each plan target next to where the pilot stands now. */
export default async function TargetsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ areaId?: string; weekTarget?: string }>
}) {
  const [{ locale }, sp, t, format] = await Promise.all([params, searchParams, getTranslations("admin.targets"), getFormatter()])
  const areaId = sp.areaId?.slice(0, 40) || undefined
  const weekTarget = parseWeekTarget(sp.weekTarget?.slice(0, 10))

  const [result, areas] = await Promise.all([
    getPlanTargets(areaId).then(
      (report) => ({ report }),
      (err: unknown) => {
        if (err instanceof ApiError) return { status: err.status }
        throw err
      },
    ),
    // The filter is optional: the page still works if the area list can't load.
    getAreas().catch(() => []),
  ])

  const header = (
    <PageHeader
      title={t("title")}
      description={t("subtitle")}
      actions={
        areas.length > 0 ? (
          <form method="get" className="flex flex-wrap items-center gap-2">
            <select
              name="areaId"
              defaultValue={areaId ?? ("report" in result ? result.report.areaId : "")}
              aria-label={t("areaLabel")}
              className={`${selectClass} w-auto`}
            >
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {locale === "ar" ? a.nameAr : a.nameEn}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-ink-2">
              {t("collection.weekTargetLabel")}
              <input
                type="number"
                name="weekTarget"
                min={TARGET_WEEK_MIN}
                max={TARGET_WEEK_MAX}
                step={1}
                defaultValue={weekTarget}
                className={`${inputClass} w-24`}
              />
            </label>
            <Button type="submit" variant="secondary" size="sm">
              {t("apply")}
            </Button>
          </form>
        ) : undefined
      }
    />
  )

  if ("status" in result) {
    return (
      <>
        {header}
        <InlineAlert>{result.status === 403 ? t("forbidden") : t("error")}</InlineAlert>
      </>
    )
  }

  const r = result.report
  const n = (value: number) => format.number(value)
  const pct = (value: number | null) => (value === null ? "—" : `${format.number(value)}%`)
  const status = (state: TargetState) => t(`status.${state}`)
  const day = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
  const weekState: TargetState = r.collection.addedThisWeek >= weekTarget ? "met" : "notMet"
  const maxDay = Math.max(1, ...r.collection.byDay.map((d) => d.count))
  const empty = r.places.total === 0 && r.doctors === 0 && r.beta.installs === 0 && r.beta.searches === 0

  return (
    <>
      {header}
      <p className="-mt-3 mb-6 text-sm text-ink-3">
        {t("generatedAt", { at: format.dateTime(new Date(r.generatedAt), { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }) })}
      </p>

      {empty ? (
        <EmptyState icon={<Target />} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <div className="space-y-10">
          <section aria-label={t("title")}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <TargetTile
                label={t("tiles.collected")}
                value={n(r.places.total)}
                target={t("target.collected")}
                state="countOnly"
                statusLabel={status("countOnly")}
              />
              <TargetTile
                label={t("tiles.verified")}
                value={pct(r.verifiedHoursAndPhone.percent)}
                detail={t("tiles.verifiedDetail", { count: n(r.verifiedHoursAndPhone.count), total: n(r.verifiedHoursAndPhone.total) })}
                target={t("target.atLeast", { value: r.verifiedHoursAndPhone.targetPercent })}
                state={shareState(r.verifiedHoursAndPhone)}
                statusLabel={status(shareState(r.verifiedHoursAndPhone))}
              />
              <TargetTile
                label={t("tiles.claimed")}
                value={pct(r.claimed.percent)}
                detail={t("tiles.claimedDetail", { count: n(r.claimed.count), total: n(r.claimed.total) })}
                target={t("target.atLeast", { value: r.claimed.targetPercent })}
                state={shareState(r.claimed)}
                statusLabel={status(shareState(r.claimed))}
              />
              <TargetTile
                label={t("tiles.installs")}
                value={n(r.beta.installs)}
                detail={t("tiles.installsDetail", { days: r.windowDays })}
                target={t("target.installs", { min: r.beta.targetInstallsMin, max: r.beta.targetInstallsMax })}
                state={r.beta.installsMet ? "met" : "notMet"}
                statusLabel={status(r.beta.installsMet ? "met" : "notMet")}
              />
              <TargetTile
                label={t("tiles.doctors")}
                value={n(r.doctors)}
                target={t("target.collected")}
                state="countOnly"
                statusLabel={status("countOnly")}
              />
            </div>
          </section>

          <section aria-labelledby="targets-collection">
            <h2 id="targets-collection" className="mb-3 text-lg font-bold text-ink">
              {t("collection.title")}
            </h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <TargetTile
                label={t("collection.weekTile", { from: day(r.collection.week.from), to: day(r.collection.week.to) })}
                value={n(r.collection.addedThisWeek)}
                detail={t("collection.verifiedThisWeek", { count: n(r.collection.verifiedThisWeek) })}
                target={t("collection.weekTarget", { value: n(weekTarget) })}
                state={weekState}
                statusLabel={t(`collection.status.${weekState}`)}
              />
              <div className="rounded-lg border border-separator bg-surface p-5">
                <h3 className="text-sm font-medium text-ink-2">{t("collection.byDay")}</h3>
                <ul className="mt-3 space-y-1.5">
                  {[...r.collection.byDay].reverse().map((d) => (
                    <li key={d.day} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2 text-sm">
                      <span className="text-ink-2">{day(d.day)}</span>
                      <span className="h-2 rounded-full bg-surface-2" aria-hidden>
                        <span className="block h-2 rounded-full bg-brand" style={{ width: `${(d.count / maxDay) * 100}%` }} />
                      </span>
                      <span className="text-end font-semibold tabular-nums text-ink">{n(d.count)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-separator bg-surface p-5">
                <h3 className="text-sm font-medium text-ink-2">{t("collection.byPerson")}</h3>
                {r.collection.byPerson.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-3">{t("collection.noPeople")}</p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {r.collection.byPerson.map((p) => (
                      <li key={p.name ?? "-"} className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate text-ink-2" dir="auto">
                          {p.name ?? t("collection.unknownPerson")}
                        </span>
                        <span className="font-semibold tabular-nums text-ink">{n(p.count)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-ink-3">{t("collection.note")}</p>
          </section>

          <section aria-labelledby="targets-types">
            <h2 id="targets-types" className="mb-3 text-lg font-bold text-ink">
              {t("byType.title")}
            </h2>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7">
              {TARGETS_PLACE_TYPES.map((type) => (
                <Figure key={type} label={t(`byType.${type}`)} value={n(r.places.byType[type])} />
              ))}
              <Figure label={t("byType.other")} value={n(r.places.other)} />
            </dl>
          </section>

          <section aria-labelledby="targets-owners">
            <h2 id="targets-owners" className="mb-3 text-lg font-bold text-ink">
              {t("owners.title", { days: r.windowDays })}
            </h2>
            <dl className="grid grid-cols-2 gap-4 sm:max-w-md">
              <Figure label={t("owners.changes")} value={n(r.ownerUpdates.changes)} />
              <Figure label={t("owners.places")} value={n(r.ownerUpdates.places)} />
            </dl>
          </section>

          <section aria-labelledby="targets-beta">
            <h2 id="targets-beta" className="mb-3 text-lg font-bold text-ink">
              {t("beta.title", { days: r.windowDays })}
            </h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Figure label={t("beta.searches")} value={n(r.beta.searches)} />
              <Figure label={t("beta.actions")} value={n(r.beta.actions.total)} />
              <Figure label={t("beta.ratio")} value={r.beta.actionsPer100Searches === null ? "—" : n(r.beta.actionsPer100Searches)} />
            </dl>
            <p className="mt-2 max-w-2xl text-sm text-ink-3">{t("beta.ratioNote")}</p>
          </section>

          <section aria-labelledby="targets-defs" className="rounded-lg border border-separator bg-surface-2/50 p-5">
            <h2 id="targets-defs" className="text-base font-bold text-ink">
              {t("definitions.title")}
            </h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-6 text-ink-2">
              <li>{t("definitions.verified")}</li>
              <li>{t("definitions.claimed")}</li>
              <li>{t("definitions.collected")}</li>
              <li>{t("definitions.demo")}</li>
            </ul>
          </section>
        </div>
      )}
    </>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-separator bg-surface p-4">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-ink">{value}</dd>
    </div>
  )
}
