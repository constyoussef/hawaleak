import { Target } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import { TARGETS_PLACE_TYPES, type TargetShare } from "@hawaleak/types"
import { Button, EmptyState, PageHeader } from "@hawaleak/ui"
import { TargetTile, type TargetState } from "@/components/targets/TargetTile"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { selectClass } from "@/components/forms/fieldStyles"
import { ApiError } from "@/lib/api"
import { getAreas } from "@/lib/areas"
import { getPlanTargets } from "@/lib/targets"

const shareState = (s: TargetShare): TargetState => (s.percent === null ? "noData" : s.met ? "met" : "notMet")

/** The Week 13 review: each plan target next to where the pilot stands now. */
export default async function TargetsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ areaId?: string }>
}) {
  const [{ locale }, sp, t, format] = await Promise.all([params, searchParams, getTranslations("admin.targets"), getFormatter()])
  const areaId = sp.areaId?.slice(0, 40) || undefined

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
