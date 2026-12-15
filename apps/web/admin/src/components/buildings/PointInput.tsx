"use client"

import { useTranslations } from "next-intl"
import { Field, Input } from "@hawaleak/ui"
import { splitPoint } from "@/lib/buildings/point"

/**
 * A point as two text inputs (BL1.5b). Arabic digits are fine and a pasted
 * "lat, lng" fills both. This is the SEAM for BL1.6a: the interactive map
 * pin picker replaces this one component and keeps its props (`lat`, `lng`
 * as text, `onChange`, `invalid`), so no form changes.
 */
export interface PointInputProps {
  lat: string
  lng: string
  onChange: (point: { lat: string; lng: string }) => void
  /** Set after a failed submit; shows the range errors. */
  invalid?: { lat?: boolean; lng?: boolean }
  /** Prefix for the input ids when two PointInputs share a page. */
  idPrefix?: string
}

export function PointInput({ lat, lng, onChange, invalid, idPrefix }: PointInputProps) {
  const t = useTranslations("buildings.point")
  const change = (key: "lat" | "lng", value: string) => {
    const both = splitPoint(value)
    onChange(both ?? { lat, lng, [key]: value })
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
      <Field label={t("lat")} required helper={t("hint")} error={invalid?.lat ? t("latInvalid") : undefined}>
        <Input id={idPrefix ? `${idPrefix}-lat` : undefined} value={lat} onChange={(e) => change("lat", e.target.value)} inputMode="decimal" required ltr />
      </Field>
      <Field label={t("lng")} required error={invalid?.lng ? t("lngInvalid") : undefined}>
        <Input id={idPrefix ? `${idPrefix}-lng` : undefined} value={lng} onChange={(e) => change("lng", e.target.value)} inputMode="decimal" required ltr />
      </Field>
    </div>
  )
}
