"use client"

import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { ExternalLink } from "lucide-react"
import type { Point } from "@/lib/buildings/point"

export interface MapEntrance extends Point {
  isPrimary: boolean
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5

/**
 * Static Mapbox picture: the building as a big teal pin, entrances as small
 * amber pins and the primary entrance as a red star. Like the area preview
 * it needs NEXT_PUBLIC_MAPBOX_TOKEN; the OpenStreetMap link works without it.
 */
export function BuildingMap({ building, entrances = [] }: { building: Point | null; entrances?: MapEntrance[] }) {
  const t = useTranslations("buildings.map")
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ""
  // Wait for typing to settle so each keystroke isn't a Mapbox request.
  const [shown, setShown] = useState(building)
  const [failed, setFailed] = useState<string | null>(null)
  const key = `${building?.lat},${building?.lng}`
  useEffect(() => {
    const id = setTimeout(() => setShown(building), 600)
    return () => clearTimeout(id)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!building || !shown) return <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("needPoint")}</p>

  const pins = [
    ...entrances.map((e) => `pin-s${e.isPrimary ? "-star+dc2626" : "+d97706"}(${round5(e.lng)},${round5(e.lat)})`),
    `pin-l+0f766e(${round5(shown.lng)},${round5(shown.lat)})`,
  ].join(",")
  // One point has nothing to fit: a fixed street-level zoom instead of "auto".
  const view = entrances.length === 0 ? `${round5(shown.lng)},${round5(shown.lat)},17` : "auto"
  const src = `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${pins}/${view}/640x320@2x?padding=48&access_token=${token}`
  const osm = `https://www.openstreetmap.org/?mlat=${building.lat}&mlon=${building.lng}#map=18/${building.lat}/${building.lng}`

  return (
    <figure className="space-y-2">
      {token && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element -- static Mapbox preview, like the place form
        <img src={src} alt={t("alt")} width={640} height={320} onError={() => setFailed(src)} className="w-full rounded-md border border-separator" />
      ) : (
        <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t(token ? "unavailable" : "noToken")}</p>
      )}
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-2">
        <span>{entrances.length > 0 ? t("legendEntrances") : t("legend")}</span>
        <a href={osm} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-text hover:underline">
          {t("openOsm")}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </figcaption>
    </figure>
  )
}
