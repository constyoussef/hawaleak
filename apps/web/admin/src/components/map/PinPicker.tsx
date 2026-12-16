"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { useTranslations } from "next-intl"
import { ExternalLink } from "lucide-react"
import { adminMap } from "@hawaleak/tokens"
import { Button, Field, Input } from "@hawaleak/ui"
import { formatDistance, movedMetres } from "@/lib/buildings/geo"
import { parsePoint, splitPoint, type Point } from "@/lib/buildings/point"
import { needsMoveConfirm, pointKey, roundCoord } from "@/lib/map/pin"
import type { MapStyle, PinMarker } from "./PinMap"

// Mapbox GL is large and needs the browser: its own chunk, never rendered on the server.
const PinMap = dynamic(() => import("./PinMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-surface-2" aria-hidden />,
})

const REFERENCE_COLOR = adminMap.reference

export interface ReferencePoint extends Point {
  id: string
  label?: string
}

export interface PinPickerProps {
  /** The point as typed text (Arabic digits are fine). */
  lat: string
  lng: string
  onChange: (point: { lat: string; lng: string }) => void
  /** Set after a failed submit; shows the range errors. */
  invalid?: { lat?: boolean; lng?: boolean }
  /** Prefix for the input ids when two pickers share a page. */
  idPrefix?: string
  /** Muted markers: the building point, other entrances, the saved point. */
  reference?: ReferencePoint[]
  /** The saved point: moves beyond 200 m from it need a confirm. */
  savedPoint?: Point | null
  /** An area's circle, drawn behind the pin. */
  areaCircle?: { center: Point; radiusM: number }
  /** Where the map opens when there is no point yet. */
  areaCenter?: Point | null
  /**
   * Called with true while the pin is more than 200 m from `savedPoint` and
   * not yet confirmed: the form disables its save button.
   */
  onBlockedChange?: (blocked: boolean) => void
  /** Hide the lat/lng inputs (the form already has its own, e.g. react-hook-form). */
  hideFields?: boolean
  /** Markers only: no drag, no click, no inputs (the BL2d evidence view). */
  readOnly?: boolean
  /** Extra markers, each with its own colour per kind (readOnly view). */
  markers?: PinMarker[]
  /** The map's height class. */
  heightClass?: string
}

/**
 * The map pin picker (BL1.6a): a draggable pin and click-to-place on Mapbox,
 * with the lat/lng fields kept in two-way sync as the keyboard fallback. It
 * replaces PointInput and keeps its props. Without a token (or when the map
 * can't load) only the fields and an OpenStreetMap link show.
 */
export function PinPicker({
  lat,
  lng,
  onChange,
  invalid,
  idPrefix,
  reference = [],
  savedPoint = null,
  areaCircle,
  areaCenter = null,
  onBlockedChange,
  hideFields = false,
  readOnly = false,
  markers = [],
  heightClass = "h-72",
}: PinPickerProps) {
  const t = useTranslations("buildings.point")
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ""
  const [style, setStyle] = useState<MapStyle>("streets")
  const [failed, setFailed] = useState(false)
  const [confirmedAt, setConfirmedAt] = useState("")

  const point = parsePoint(lat, lng)
  const moved = movedMetres(savedPoint, point)
  const confirmNeeded = needsMoveConfirm(moved)
  const blocked = !readOnly && confirmNeeded && confirmedAt !== pointKey(point)
  useEffect(() => {
    onBlockedChange?.(blocked)
    return () => onBlockedChange?.(false)
  }, [blocked]) // eslint-disable-line react-hooks/exhaustive-deps -- the callback is a setter

  const mapMarkers = useMemo<PinMarker[]>(
    () => [...reference.map((r) => ({ ...r, color: REFERENCE_COLOR })), ...markers],
    [reference, markers],
  )

  const change = (key: "lat" | "lng", value: string) => {
    const both = splitPoint(value)
    onChange(both ?? { lat, lng, [key]: value })
  }
  const place = (p: Point) => onChange({ lat: String(roundCoord(p.lat)), lng: String(roundCoord(p.lng)) })

  const showMap = Boolean(token) && !failed
  const distance = moved === null ? null : formatDistance(moved)
  const osm = point ? `https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lng}#map=18/${point.lat}/${point.lng}` : null

  return (
    <div className="space-y-3">
      {showMap ? (
        <div className="space-y-2">
          <div className="relative">
            <div className={`${heightClass} overflow-hidden rounded-md border border-separator bg-surface-2`}>
              <PinMap
                token={token}
                style={style}
                point={point}
                onMove={place}
                readOnly={readOnly}
                markers={mapMarkers}
                areaCircle={areaCircle}
                areaCenter={areaCenter}
                ariaLabel={t("mapLabel")}
                onError={() => setFailed(true)}
                className="h-full w-full"
              />
            </div>
            <div role="group" aria-label={t("styleLabel")} className="absolute end-2 top-2 z-10 flex gap-1 rounded-md bg-surface/95 p-1 shadow-overlay">
              {(["streets", "satellite"] as const).map((s) => (
                <Button key={s} type="button" size="sm" variant={style === s ? "secondary" : "plain"} aria-pressed={style === s} onClick={() => setStyle(s)}>
                  {t(s)}
                </Button>
              ))}
            </div>
          </div>
          <p className="text-[13px] text-ink-2">{readOnly ? null : t("mapHint")}</p>
        </div>
      ) : (
        <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t(token ? "unavailable" : "noToken")}</p>
      )}

      {!readOnly && !hideFields && (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <Field label={t("lat")} required helper={t("hint")} error={invalid?.lat ? t("latInvalid") : undefined}>
            <Input id={idPrefix ? `${idPrefix}-lat` : undefined} value={lat} onChange={(e) => change("lat", e.target.value)} inputMode="decimal" required ltr />
          </Field>
          <Field label={t("lng")} required error={invalid?.lng ? t("lngInvalid") : undefined}>
            <Input id={idPrefix ? `${idPrefix}-lng` : undefined} value={lng} onChange={(e) => change("lng", e.target.value)} inputMode="decimal" required ltr />
          </Field>
        </div>
      )}

      {!readOnly && distance && (
        <p className="text-[13px] text-ink-2" aria-live="polite">
          {t("moved", { distance: t(distance.unit === "m" ? "metres" : "km", { value: distance.value }) })}
        </p>
      )}

      {blocked && (
        <div role="alert" className="space-y-2 rounded-md border border-closing-soon/40 bg-closing-soon-soft p-3">
          <p className="text-sm font-bold text-ink">{t("confirmTitle")}</p>
          <p className="text-sm text-ink-2">{t("confirmBody")}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmedAt(pointKey(point))}>
            {t("confirm")}
          </Button>
        </div>
      )}
      {!readOnly && confirmNeeded && !blocked && <p className="text-[13px] font-medium text-ink-2">{t("confirmed")}</p>}

      {osm && !showMap && (
        <a href={osm} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-text hover:underline">
          {t("openOsm")}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      )}
    </div>
  )
}
