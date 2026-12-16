"use client"

import { useEffect, useMemo, useState } from "react"
import { useFormContext } from "react-hook-form"
import { useLocale, useTranslations } from "next-intl"
import { Building2, ExternalLink, Search, X } from "lucide-react"
import type { LocationStatus } from "@hawaleak/types"
import { Button, Field } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { loadBuilding, nearbyBuildings, searchBuildings } from "@/lib/actions/buildings"
import { floorName, sortFloors } from "@hawaleak/utils"
import { FAR_FROM_BUILDING_M, distanceM, formatDistance, isFarFromBuilding } from "@/lib/buildings/geo"
import { chooseBuilding, chooseFloor, chooseUnit, type LinkChoice } from "@/lib/buildings/links"
import { previewNavigation } from "@/lib/buildings/navigation"
import { linkErrorField, type LinkField } from "@/lib/buildings/errors"
import type { Point } from "@/lib/buildings/point"
import type { BuildingCandidate, PickerBuilding } from "@/lib/types/buildings"
import { addressLine, buildingTitle } from "../../buildings/format"
import { selectClass, checkboxClass, inputClass } from "../fieldStyles"
import { FormSection } from "../../ui/FormSection"

type Listed = Pick<BuildingCandidate, "id" | "name" | "nameAr" | "street" | "streetAr" | "buildingNumber" | "landmark" | "landmarkAr"> & { distanceM?: number }

/**
 * "في مبنى" (BL1.5b): link the place to a building, then floor, unit and
 * entrance. The links live in PlaceForm's state; this edits them. Must
 * render inside the form's <FormProvider> (it reads the place's pin).
 */
export function BuildingSection({
  link,
  onChange,
  initialBuilding,
  areaSlug,
  pinStatus,
  errorCode,
}: {
  link: LinkChoice
  onChange: (next: LinkChoice) => void
  /** Edit: the building the place is already in (with entrances, floors and units). */
  initialBuilding: PickerBuilding | null
  /** The place's area (slug) to search in; unknown for a new place. */
  areaSlug: string | null
  /** Edit: the place pin's trust now (a VERIFIED pin goes back to UNVERIFIED when the building's point is taken). */
  pinStatus: LocationStatus | null
  /** The API's 400 code from the last save, shown beside the field it is about. */
  errorCode: string | null
}) {
  const t = useTranslations("forms.building")
  const tn = useTranslations("buildings")
  const tf = useTranslations("buildings.floors")
  const te = useTranslations("buildings.entrances")
  const locale = useLocale()
  const { watch } = useFormContext()
  const lat = watch("lat")
  const lng = watch("lng")
  const placePoint: Point | null = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null

  const [building, setBuilding] = useState<PickerBuilding | null>(initialBuilding)
  const [picking, setPicking] = useState(!initialBuilding)
  const [loading, setLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [fetchedNearby, setNearby] = useState<BuildingCandidate[]>([])
  const [q, setQ] = useState("")
  const [fetchedFound, setFound] = useState<Listed[] | null>(null)
  const [initiallyOpen] = useState(Boolean(initialBuilding))

  const pointKey = placePoint ? `${placePoint.lat},${placePoint.lng}` : ""
  // Nearby (100 m) around the place's pin, while choosing.
  useEffect(() => {
    if (!picking || !placePoint) return
    let stale = false
    const id = setTimeout(async () => {
      const res = await nearbyBuildings(placePoint.lat, placePoint.lng, 100)
      if (!stale) setNearby(res.ok ? res.items : [])
    }, 600)
    return () => {
      stale = true
      clearTimeout(id)
    }
  }, [pointKey, picking]) // eslint-disable-line react-hooks/exhaustive-deps
  const nearby = !picking || !placePoint ? [] : fetchedNearby

  // Search in the place's area; archived buildings are never returned.
  useEffect(() => {
    if (!picking || q.trim() === "") return
    let stale = false
    const id = setTimeout(async () => {
      const res = await searchBuildings(areaSlug, q)
      if (!stale) setFound(res.ok ? res.items : [])
    }, 350)
    return () => {
      stale = true
      clearTimeout(id)
    }
  }, [q, picking, areaSlug])
  const found = !picking || q.trim() === "" ? null : fetchedFound

  const pick = async (id: string) => {
    setLoading(true)
    setLoadFailed(false)
    const res = await loadBuilding(id)
    setLoading(false)
    if (!res.ok) return setLoadFailed(true)
    setBuilding(res.building)
    setPicking(false)
    setQ("")
    onChange(chooseBuilding(id))
  }

  const remove = () => {
    setBuilding(null)
    setPicking(true)
    onChange(chooseBuilding(null))
  }

  const floors = useMemo(() => sortFloors(building?.floors ?? []), [building])
  const floorLabel = (f: (typeof floors)[number]) => floorName(f, locale, (n) => tf("levelName", { level: n }))
  const units = floors
    .filter((f) => link.floorId === null || f.id === link.floorId)
    .flatMap((f) => f.units.map((u) => ({ ...u, floor: f })))
  const entrances = building?.entrances ?? []

  const buildingPoint: Point | null = building ? { lat: building.lat, lng: building.lng } : null
  const metres = placePoint && buildingPoint ? distanceM(placePoint, buildingPoint) : null
  // With the building's point taken, the pin is the building's (the save will make it so).
  const effectivePlace = link.useBuildingPoint && buildingPoint ? buildingPoint : placePoint
  const nav = building && effectivePlace ? previewNavigation(effectivePlace, building, link.entranceId) : effectivePlace ? previewNavigation(effectivePlace, null, null) : null
  const door = nav?.kind === "ENTRANCE" ? entrances.find((e) => e.id === nav.entranceId) : undefined

  const fieldError = (field: LinkField) =>
    linkErrorField(errorCode) === field
      ? t(`errors.${errorCode}` as Parameters<typeof t>[0])
      : undefined
  const newBuildingHref = `/entry/buildings/new${placePoint ? `?lat=${placePoint.lat}&lng=${placePoint.lng}` : ""}`

  const listRow = (b: Listed) => (
    <li key={b.id}>
      <button
        type="button"
        onClick={() => void pick(b.id)}
        disabled={loading}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-start text-sm hover:bg-surface-2 disabled:opacity-60"
      >
        <span className="min-w-0">
          <span className="block font-semibold text-ink">{buildingTitle(b, locale, tn("unnamed"))}</span>
          {addressLine(b, locale) && <span className="block truncate text-[13px] text-ink-2">{addressLine(b, locale)}</span>}
        </span>
        {b.distanceM !== undefined && (
          <span className="whitespace-nowrap text-[13px] text-ink-2 tabular-nums">{tn(formatDistance(b.distanceM).unit === "m" ? "nearby.metres" : "nearby.km", { value: formatDistance(b.distanceM).value })}</span>
        )}
      </button>
    </li>
  )

  return (
    <FormSection title={t("title")} icon={<Building2 />} defaultOpen={initiallyOpen}>
      <p className="text-sm text-ink-2">{t("intro")}</p>

      {building && !picking ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-separator bg-surface-2 p-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-ink">{buildingTitle(building, locale, tn("unnamed"))}</p>
              {addressLine(building, locale) && <p className="text-[13px] text-ink-2">{addressLine(building, locale)}</p>}
              <Link href={`/entry/buildings/${building.id}`} target="_blank" className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-brand-text hover:underline">
                {t("openBuilding")}
                <ExternalLink aria-hidden className="size-3.5" />
              </Link>
            </div>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setPicking(true)}>
                {t("change")}
              </Button>
              <Button type="button" size="sm" variant="plain" onClick={remove}>
                <X aria-hidden />
                {t("remove")}
              </Button>
            </div>
          </div>
          {fieldError("buildingId") && <p role="alert" className="text-[13px] text-danger">{fieldError("buildingId")}</p>}

          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">
            <Field label={t("floor")} error={fieldError("floorId")}>
              <select value={link.floorId ?? ""} onChange={(e) => onChange(chooseFloor(link, floors, e.target.value || null))} className={selectClass}>
                <option value="">{t("noFloor")}</option>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {floorLabel(f)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("unit")} error={fieldError("unitId")}>
              <select value={link.unitId ?? ""} onChange={(e) => onChange(chooseUnit(link, floors, e.target.value || null))} className={selectClass}>
                <option value="">{t("noUnit")}</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {link.floorId === null ? `${floorLabel(u.floor)} - ${u.label}` : u.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("entrance")} error={fieldError("entranceId")}>
              <select value={link.entranceId ?? ""} onChange={(e) => onChange({ ...link, entranceId: e.target.value || null })} className={selectClass}>
                <option value="">{t("mainEntrance")}</option>
                {entrances.map((e) => (
                  <option key={e.id} value={e.id}>
                    {te(`kinds.${e.kind}`)}
                    {(locale === "ar" ? e.descriptionAr || e.description : e.description || e.descriptionAr) ? ` - ${locale === "ar" ? e.descriptionAr || e.description : e.description || e.descriptionAr}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {floors.length === 0 && <p className="text-[13px] text-ink-2">{t("noFloorsYet")}</p>}

          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" className={checkboxClass} checked={link.useBuildingPoint} onChange={(e) => onChange({ ...link, useBuildingPoint: e.target.checked })} />
              {t("useBuildingPoint")}
            </label>
            {metres !== null && (
              <p className="text-[13px] text-ink-2">
                {t("distance", { value: formatDistance(metres).value, unit: t(`units.${formatDistance(metres).unit}`) })}
              </p>
            )}
            {metres !== null && isFarFromBuilding(metres) && !link.useBuildingPoint && (
              <p role="status" className="rounded-md border border-closing-soon/40 bg-closing-soon-soft px-3 py-2 text-[13px] leading-5 text-ink">
                {t("farHint", { metres: FAR_FROM_BUILDING_M })}
              </p>
            )}
            {link.useBuildingPoint && (
              <p role="status" className="rounded-md border border-closing-soon/40 bg-closing-soon-soft px-3 py-2 text-[13px] leading-5 text-ink">
                {t(pinStatus === "VERIFIED" ? "useBuildingPointVerifiedWarning" : "useBuildingPointWarning")}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {fieldError("buildingId") && <p role="alert" className="text-[13px] text-danger">{fieldError("buildingId")}</p>}
          {building && (
            <Button type="button" size="sm" variant="plain" onClick={() => setPicking(false)}>
              {t("keepCurrent")}
            </Button>
          )}
          {nearby.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-ink">{tn("nearby.title")}</h3>
              <ul className="divide-y divide-separator rounded-md border border-separator bg-surface">{nearby.map(listRow)}</ul>
            </div>
          )}
          <div className="space-y-2">
            <label htmlFor="building-search" className="text-sm font-semibold text-ink">
              {t("search")}
            </label>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
              <input id="building-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} className={`${inputClass} ps-10`} />
            </div>
            {found !== null &&
              (found.length === 0 ? (
                <p className="text-[13px] text-ink-2">{t("noResults")}</p>
              ) : (
                <ul className="divide-y divide-separator rounded-md border border-separator bg-surface">{found.map(listRow)}</ul>
              ))}
            {loadFailed && <p role="alert" className="text-[13px] text-danger">{t("loadFailed")}</p>}
          </div>
          <Link href={newBuildingHref} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-brand-text hover:underline">
            {t("newBuilding")}
            <ExternalLink aria-hidden className="size-3.5" />
          </Link>
        </div>
      )}

      {nav && (
        <p className="rounded-md bg-surface-2 px-3 py-2.5 text-sm text-ink" data-testid="navigation-preview">
          <span className="font-semibold">{t("navigation.label")} </span>
          {nav.kind === "ENTRANCE"
            ? t("navigation.ENTRANCE", { entrance: door ? te(`kinds.${door.kind}`) : "" })
            : t(`navigation.${nav.kind}`)}
          {nav.kind === "ENTRANCE" && (locale === "ar" ? nav.descriptionAr || nav.description : nav.description || nav.descriptionAr) ? ` (${locale === "ar" ? nav.descriptionAr || nav.description : nav.description || nav.descriptionAr})` : ""}
          <span className="block text-[13px] text-ink-2">{t("navigation.note")}</span>
        </p>
      )}
    </FormSection>
  )
}
