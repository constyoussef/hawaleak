"use client"

import { useLocale, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { formatDistance } from "@/lib/buildings/geo"
import type { BuildingCandidate } from "@/lib/types/buildings"
import { addressLine, buildingTitle } from "./format"

/** Buildings found near a point: name, address, distance and a link to each. */
export function NearbyList({ items, className }: { items: BuildingCandidate[]; className?: string }) {
  const t = useTranslations("buildings")
  const locale = useLocale()
  return (
    <ul className={className ?? "divide-y divide-separator rounded-md border border-separator bg-surface"}>
      {items.map((b) => {
        const d = formatDistance(b.distanceM)
        const address = addressLine(b, locale)
        return (
          <li key={b.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
            <div className="min-w-0">
              <Link href={`/entry/buildings/${b.id}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                {buildingTitle(b, locale, t("unnamed"))}
              </Link>
              {address && <span className="block truncate text-[13px] text-ink-2">{address}</span>}
            </div>
            <span className="whitespace-nowrap text-ink-2 tabular-nums">{t(d.unit === "m" ? "nearby.metres" : "nearby.km", { value: d.value })}</span>
          </li>
        )
      })}
    </ul>
  )
}
