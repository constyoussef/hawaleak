import { useTranslations } from "next-intl"
import type { PlaceLocation } from "@hawaleak/types"

/**
 * Read-only: where the pin came from and how far to trust it (ADR-053).
 * The server sets all of it; the form never sends it.
 */
export function LocationState({ place }: { place: Record<string, unknown> }) {
  const t = useTranslations("forms.locationState")
  const location = place.location as PlaceLocation | undefined
  const source = typeof place.locationSource === "string" ? place.locationSource : null
  const version = typeof place.locationVersion === "number" ? place.locationVersion : null
  if (!location && !source) return null

  const rows: [string, string][] = []
  if (source) rows.push([t("source"), t(`sources.${source}` as Parameters<typeof t>[0])])
  rows.push([
    t("accuracy"),
    typeof location?.accuracyM === "number" ? t("accuracyValue", { metres: location.accuracyM }) : t("accuracyUnknown"),
  ])
  if (location) rows.push([t("status"), t(`statuses.${location.status}` as Parameters<typeof t>[0])])
  if (version !== null) rows.push([t("version"), String(version)])

  return (
    <div className="mt-4 rounded-md border border-separator bg-surface-2 p-3">
      <h3 className="text-sm font-semibold text-ink">{t("title")}</h3>
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-ink-2">{label}</dt>
            <dd className="font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] leading-5 text-ink-2">{t("readOnly")}</p>
    </div>
  )
}
