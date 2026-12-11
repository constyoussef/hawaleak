import { BarChart3, Compass, MapPin, MessageCircle, Navigation, Phone, Search, Smartphone } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import { USAGE_KINDS, type UsageKind } from "@hawaleak/types"
import { Button, EmptyState, PageHeader } from "@hawaleak/ui"
import { DailyTable, SearchTermsTable, TopPlacesTable, type UsageLabels } from "@/components/usage/UsageParts"
import { StatCard, type StatTone } from "@/components/ui/StatCard"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { selectClass } from "@/components/forms/fieldStyles"
import { Link } from "@/i18n/navigation"
import { ApiError } from "@/lib/api"
import { getAreas } from "@/lib/areas"
import { getUsageSummary } from "@/lib/usage"
import { USAGE_PRESETS, parsePreset, rangeFor } from "@/lib/usage-range"

const KIND_VIEW: Record<UsageKind, { icon: LucideIcon; tone: StatTone }> = {
  APP_OPEN: { icon: Smartphone, tone: "brand" },
  PLACE_VIEW: { icon: MapPin, tone: "info" },
  CALL: { icon: Phone, tone: "success" },
  WHATSAPP: { icon: MessageCircle, tone: "success" },
  DIRECTIONS: { icon: Navigation, tone: "warning" },
}

/** How people use the app: totals, daily numbers, top places and what they search for (ADR-049). */
export default async function UsagePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ range?: string; areaId?: string }>
}) {
  const [{ locale }, sp, t, format] = await Promise.all([params, searchParams, getTranslations("admin.usage"), getFormatter()])
  const preset = parsePreset(sp.range)
  const areaId = sp.areaId?.slice(0, 40) || undefined
  const { from, to } = rangeFor(preset)

  const [result, areas] = await Promise.all([
    getUsageSummary({ from, to, areaId }).then(
      (summary) => ({ summary }),
      (err: unknown) => {
        if (err instanceof ApiError) return { status: err.status }
        throw err
      },
    ),
    // The filter is optional: the page still works if the area list can't load.
    getAreas().catch(() => []),
  ])

  const n = (value: number) => format.number(value)
  const formatDay = (day: string) => format.dateTime(new Date(`${day}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" })
  const labels: UsageLabels = {
    kinds: Object.fromEntries(USAGE_KINDS.map((k) => [k, t(`kinds.${k}`)])) as Record<UsageKind, string>,
    day: t("table.day"),
    searches: t("table.searches"),
    zeroResult: t("table.zeroResult"),
    phones: t("table.phones"),
    place: t("table.place"),
    count: t("table.count"),
    term: t("table.term"),
    noRows: t("table.noRows"),
  }

  const header = (
    <PageHeader
      title={t("title")}
      description={t("subtitle")}
      actions={
        <form method="get" className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t("rangeLabel")} className="flex gap-1">
            {USAGE_PRESETS.map((p) => (
              <Button key={p} asChild variant={p === preset ? "primary" : "secondary"} size="sm">
                <Link href={{ pathname: "/usage", query: { range: p, ...(areaId && { areaId }) } }} aria-current={p === preset ? "true" : undefined}>
                  {t("preset", { days: p })}
                </Link>
              </Button>
            ))}
          </div>
          {areas.length > 0 ? (
            <>
              <input type="hidden" name="range" value={preset} />
              <select name="areaId" defaultValue={areaId ?? ""} aria-label={t("areaLabel")} className={`${selectClass} w-auto`}>
                <option value="">{t("allAreas")}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {locale === "ar" ? a.nameAr : a.nameEn}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="secondary" size="sm">
                {t("apply")}
              </Button>
            </>
          ) : null}
        </form>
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

  const s = result.summary
  const totals = Object.fromEntries(USAGE_KINDS.map((k) => [k, s.days.reduce((sum, d) => sum + d.counts[k], 0)])) as Record<UsageKind, number>
  const searchCount = s.days.reduce((sum, d) => sum + d.searches, 0)
  const empty = searchCount === 0 && USAGE_KINDS.every((k) => totals[k] === 0)

  return (
    <>
      {header}
      <p className="-mt-3 mb-6 text-sm text-ink-3">{t("range", { from: formatDay(s.from), to: formatDay(s.to) })}</p>

      {empty ? (
        <EmptyState icon={<BarChart3 />} title={t("empty.title")} description={t("empty.description")} />
      ) : (
        <div className="space-y-10">
          <section aria-labelledby="usage-totals">
            <h2 id="usage-totals" className="mb-3 text-lg font-bold text-ink">
              {t("totalsTitle")}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {USAGE_KINDS.map((k) => (
                <StatCard key={k} label={labels.kinds[k]} value={n(totals[k])} icon={KIND_VIEW[k].icon} tone={KIND_VIEW[k].tone} />
              ))}
              <StatCard label={t("table.searches")} value={n(searchCount)} icon={Search} tone="neutral" />
              <StatCard
                label={t("uniqueInstalls")}
                value={s.uniqueInstalls.count === null ? "—" : n(s.uniqueInstalls.count)}
                icon={Compass}
                tone="neutral"
              />
            </div>
            {s.uniqueInstalls.partial ? <p className="mt-2 text-sm text-ink-3">{s.uniqueInstalls.note ?? t("installsPartial")}</p> : null}
          </section>

          <section aria-labelledby="usage-wanted" className="rounded-lg border border-brand-text/30 bg-brand-soft/40 p-5">
            <h2 id="usage-wanted" className="text-lg font-bold text-ink">
              {t("wanted.title")}
            </h2>
            <p className="mb-4 mt-1 max-w-2xl text-[15px] leading-7 text-ink-2">{t("wanted.description", { min: s.minTermCount })}</p>
            <SearchTermsTable rows={s.topZeroResultSearches} labels={labels} />
            {s.searchWordsFrom ? <p className="mt-2 text-sm text-ink-3">{t("wanted.since", { day: formatDay(s.searchWordsFrom) })}</p> : null}
          </section>

          <section aria-labelledby="usage-terms">
            <h2 id="usage-terms" className="mb-3 text-lg font-bold text-ink">
              {t("topSearchesTitle")}
            </h2>
            <SearchTermsTable rows={s.topSearches} labels={labels} />
          </section>

          <section aria-labelledby="usage-places">
            <h2 id="usage-places" className="mb-3 text-lg font-bold text-ink">
              {t("topPlacesTitle")}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
              {(["PLACE_VIEW", "CALL", "WHATSAPP", "DIRECTIONS"] as const).map((k) => (
                <div key={k} className="space-y-2">
                  <h3 className="text-base font-semibold text-ink-2">{labels.kinds[k]}</h3>
                  <TopPlacesTable rows={s.topPlaces[k]} labels={labels} locale={locale} />
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="usage-daily">
            <h2 id="usage-daily" className="mb-3 text-lg font-bold text-ink">
              {t("dailyTitle")}
            </h2>
            <DailyTable days={s.days} labels={labels} formatDay={formatDay} formatNumber={n} />
          </section>
        </div>
      )}
    </>
  )
}
