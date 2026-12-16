"use client"

import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { ExternalLink } from "lucide-react"
import { adminMap } from "@hawaleak/tokens"

type Circle = { lat: number; lng: number; radiusKm: number }

const KM_PER_DEG_LAT = 110.574
const round4 = (n: number) => Math.round(n * 1e4) / 1e4

/** A circle as a closed GeoJSON ring (lng, lat), 40 points. */
function ring({ lat, lng, radiusKm }: Circle): [number, number][] {
  const kmPerDegLng = 111.32 * Math.cos((lat * Math.PI) / 180)
  const points: [number, number][] = []
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * 2 * Math.PI
    points.push([round4(lng + (radiusKm * Math.sin(a)) / kmPerDegLng), round4(lat + (radiusKm * Math.cos(a)) / KM_PER_DEG_LAT)])
  }
  return points
}

const feature = (c: Circle, current: boolean) => ({
  type: "Feature",
  properties: current
    ? { stroke: adminMap.pin, "stroke-width": 3, fill: adminMap.pinFill, "fill-opacity": 0.18 }
    : { stroke: adminMap.reference, "stroke-width": 2, fill: adminMap.referenceFill, "fill-opacity": 0.12 },
  geometry: { type: "Polygon", coordinates: [ring(c)] },
})

const valid = (c: Circle) =>
  Number.isFinite(c.lat) &&
  Number.isFinite(c.lng) &&
  Math.abs(c.lat) <= 90 &&
  Math.abs(c.lng) <= 180 &&
  c.radiusKm >= 0.5 &&
  c.radiusKm <= 50

/** Areas close enough to the edited one to matter for overlaps (at most 4). */
function neighbours(area: Circle, others: Circle[]) {
  const kmBetween = (a: Circle, b: Circle) => {
    const dLat = (a.lat - b.lat) * KM_PER_DEG_LAT
    const dLng = (a.lng - b.lng) * 111.32 * Math.cos((a.lat * Math.PI) / 180)
    return Math.hypot(dLat, dLng)
  }
  return others
    .map((o) => ({ o, d: kmBetween(area, o) - area.radiusKm - o.radiusKm }))
    .filter(({ d }) => d < 15)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4)
    .map(({ o }) => o)
}

/**
 * Static Mapbox picture of the area's circle and centre, with nearby areas
 * in grey so overlaps show. Like the place form's preview it needs
 * NEXT_PUBLIC_MAPBOX_TOKEN; the OpenStreetMap link works without it.
 */
export function AreaMapPreview({ area, others }: { area: Circle; others: Circle[] }) {
  const t = useTranslations("admin.areas.map")
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ""
  // Wait for typing to settle so each keystroke isn't a Mapbox request.
  const [shown, setShown] = useState(area)
  // The URL whose image failed (e.g. a token without static-image access).
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    const id = setTimeout(() => setShown(area), 600)
    return () => clearTimeout(id)
  }, [area.lat, area.lng, area.radiusKm]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!valid(area)) return <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("needCentre")}</p>

  const osm = `https://www.openstreetmap.org/?mlat=${area.lat}&mlon=${area.lng}#map=12/${area.lat}/${area.lng}`
  const near = neighbours(shown, others)
  const overlay = [
    `geojson(${encodeURIComponent(JSON.stringify({ type: "FeatureCollection", features: [...near.map((o) => feature(o, false)), feature(shown, true)] }))})`,
    `pin-s+0f766e(${round4(shown.lng)},${round4(shown.lat)})`,
  ].join(",")
  const src = `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${overlay}/auto/640x320@2x?padding=24&access_token=${token}`

  return (
    <figure className="space-y-2">
      {token && valid(shown) && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element -- static Mapbox preview, like the place form
        <img
          src={src}
          alt={t("alt")}
          width={640}
          height={320}
          onError={() => setFailed(src)}
          className="w-full rounded-md border border-separator"
        />
      ) : (
        <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t(token ? "unavailable" : "noToken")}</p>
      )}
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-2">
        <span>{near.length > 0 ? t("legendOthers") : t("legend")}</span>
        <a href={osm} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-text hover:underline">
          {t("openOsm")}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </figcaption>
    </figure>
  )
}
