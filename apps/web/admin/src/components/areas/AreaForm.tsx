"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { StaffArea } from "@hawaleak/types"
import { Button, Field, Input, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { createArea, updateArea } from "@/lib/actions/areas"
import { InlineAlert } from "../ui/InlineAlert"
import { AreaMapPreview } from "./AreaMapPreview"

/** Same rules as the API's DTO, so most mistakes are caught before sending. */
const SLUG = /^[a-z][a-z0-9-]{1,39}$/

type Draft = {
  slug: string
  slugAr: string
  nameAr: string
  nameEn: string
  governorateAr: string
  governorateEn: string
  cityAr: string
  cityEn: string
  lat: string
  lng: string
  radiusKm: string
  sort: string
}

/** Arabic-Indic digits and the Arabic decimal/thousands marks as plain ASCII. */
export const asciiNumber = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".")
    .replace(/٬/g, "")
    .trim()

const num = (text: string) => (text.trim() === "" ? NaN : Number(asciiNumber(text)))

/** "30.7283, 31.797" pasted from a map app: both numbers at once. */
export function splitPoint(text: string): { lat: string; lng: string } | null {
  const m = asciiNumber(text).match(/^(-?\d+(?:\.\d+)?)\s*[,،\s]\s*(-?\d+(?:\.\d+)?)$/)
  return m ? { lat: m[1], lng: m[2] } : null
}

function draftOf(a?: StaffArea): Draft {
  return {
    slug: a?.slug ?? "",
    slugAr: a?.slugAr ?? "",
    nameAr: a?.nameAr ?? "",
    nameEn: a?.nameEn ?? "",
    governorateAr: a?.governorateAr ?? "",
    governorateEn: a?.governorateEn ?? "",
    cityAr: a?.cityAr ?? "",
    cityEn: a?.cityEn ?? "",
    lat: a ? String(a.lat) : "",
    lng: a ? String(a.lng) : "",
    radiusKm: String(a?.radiusKm ?? 8),
    sort: String(a?.sort ?? 10),
  }
}

/**
 * Create (no `area`) or edit an area's own fields. New areas start
 * COLLECTING; the status is switched from the status panel.
 */
export function AreaForm({ area, others }: { area?: StaffArea; others: StaffArea[] }) {
  const t = useTranslations("admin.areas.form")
  const router = useRouter()
  const toast = useToast()
  const isEdit = Boolean(area)
  const [draft, setDraft] = useState<Draft>(() => draftOf(area))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const [invalid, setInvalid] = useState<Partial<Record<keyof Draft, boolean>>>({})
  // Editing a field clears its error; submit checks everything again.
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setInvalid((i) => ({ ...i, [key]: false }))
  }

  const setCoordinate = (key: "lat" | "lng", value: string) => {
    const both = splitPoint(value)
    if (!both) return set(key, value)
    setDraft((d) => ({ ...d, ...both }))
    setInvalid((i) => ({ ...i, lat: false, lng: false }))
  }

  const lat = num(draft.lat)
  const lng = num(draft.lng)
  const radiusKm = num(draft.radiusKm)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const problems = {
      slug: !isEdit && !SLUG.test(draft.slug),
      slugAr: draft.slugAr.trim() === "",
      nameAr: draft.nameAr.trim() === "",
      nameEn: draft.nameEn.trim() === "",
      lat: !(Math.abs(lat) <= 90),
      lng: !(Math.abs(lng) <= 180),
      radiusKm: !(radiusKm >= 0.5 && radiusKm <= 50),
    }
    setInvalid(problems)
    if (Object.values(problems).some(Boolean)) return
    setPending(true)
    setError(false)
    const body = {
      // Spaces in the Arabic slug become dashes, like the latin one.
      slugAr: draft.slugAr.trim().replace(/\s+/g, "-"),
      nameAr: draft.nameAr.trim(),
      nameEn: draft.nameEn.trim(),
      // Blank clears (the API turns it into null).
      governorateAr: draft.governorateAr.trim(),
      governorateEn: draft.governorateEn.trim(),
      cityAr: draft.cityAr.trim(),
      cityEn: draft.cityEn.trim(),
      lat,
      lng,
      radiusKm,
      sort: Math.max(0, Math.trunc(num(draft.sort) || 0)),
      ...(!isEdit && { slug: draft.slug }),
    }
    const result = area ? await updateArea(area.id, body) : await createArea(body)
    setPending(false)
    if (!result.ok) {
      setError(result.conflict ? t("slugTaken") : result.message)
      return
    }
    toast({ title: t(isEdit ? "saved" : "created"), tone: "success" })
    if (!isEdit) router.push(`/areas/${result.id}`)
    else router.refresh()
  }

  const err = (key: keyof Draft, message: string) => (invalid[key] ? message : undefined)

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Field label={t("nameAr")} required error={err("nameAr", t("required"))}>
          <Input value={draft.nameAr} onChange={(e) => set("nameAr", e.target.value)} required maxLength={60} dir="rtl" />
        </Field>
        <Field label={t("nameEn")} required error={err("nameEn", t("required"))}>
          <Input value={draft.nameEn} onChange={(e) => set("nameEn", e.target.value)} required maxLength={60} ltr />
        </Field>
        <Field label={t("governorateAr")}>
          <Input value={draft.governorateAr} onChange={(e) => set("governorateAr", e.target.value)} maxLength={60} dir="rtl" />
        </Field>
        <Field label={t("governorateEn")}>
          <Input value={draft.governorateEn} onChange={(e) => set("governorateEn", e.target.value)} maxLength={60} ltr />
        </Field>
        <Field label={t("cityAr")}>
          <Input value={draft.cityAr} onChange={(e) => set("cityAr", e.target.value)} maxLength={60} dir="rtl" />
        </Field>
        <Field label={t("cityEn")}>
          <Input value={draft.cityEn} onChange={(e) => set("cityEn", e.target.value)} maxLength={60} ltr />
        </Field>
        {isEdit ? (
          <Field label={t("slug")} helper={t("slugFixed")}>
            <Input value={draft.slug} readOnly disabled ltr />
          </Field>
        ) : (
          <Field label={t("slug")} required helper={t("slugHint")} error={err("slug", t("slugInvalid"))}>
            <Input
              value={draft.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase())}
              required
              maxLength={40}
              ltr
              aria-invalid={invalid.slug || undefined}
            />
          </Field>
        )}
        <Field label={t("slugAr")} required helper={t("slugArHint")} error={err("slugAr", t("required"))}>
          <Input value={draft.slugAr} onChange={(e) => set("slugAr", e.target.value)} required maxLength={40} dir="rtl" />
        </Field>
        <Field label={t("lat")} required helper={t("pointHint")} error={err("lat", t("latInvalid"))}>
          <Input value={draft.lat} onChange={(e) => setCoordinate("lat", e.target.value)} inputMode="decimal" required ltr />
        </Field>
        <Field label={t("lng")} required error={err("lng", t("lngInvalid"))}>
          <Input value={draft.lng} onChange={(e) => setCoordinate("lng", e.target.value)} inputMode="decimal" required ltr />
        </Field>
        <Field label={t("radiusKm")} required helper={t("radiusHint")} error={err("radiusKm", t("radiusInvalid"))}>
          <Input value={draft.radiusKm} onChange={(e) => set("radiusKm", e.target.value)} inputMode="decimal" required ltr />
        </Field>
        <Field label={t("sort")} helper={t("sortHint")}>
          <Input value={draft.sort} onChange={(e) => set("sort", e.target.value)} inputMode="numeric" ltr />
        </Field>
      </div>

      <AreaMapPreview area={{ lat, lng, radiusKm }} others={others.filter((o) => o.id !== area?.id)} />

      {error !== false && <InlineAlert>{error ?? t("error")}</InlineAlert>}
      <Button type="submit" loading={pending}>
        {pending ? t("saving") : t(isEdit ? "save" : "create")}
      </Button>
    </form>
  )
}
