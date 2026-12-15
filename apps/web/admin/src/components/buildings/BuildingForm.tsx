'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Button, Field, Input, useToast } from '@hawaleak/ui'
import { useRouter, Link } from '@/i18n/navigation'
import {
  createBuilding,
  nearbyBuildings,
  updateBuilding,
} from '@/lib/actions/buildings'
import { hasIdentity } from '@/lib/buildings/display'
import { parseNumber, parsePoint } from '@/lib/buildings/point'
import type {
  BuildingCandidate,
  BuildingRow,
  Entrance,
} from '@/lib/types/buildings'
import { InlineAlert } from '../ui/InlineAlert'
import { NearbyList } from './NearbyList'
import { PinPicker } from '../map/PinPicker'
import { addressLine, buildingTitle } from './format'

type Draft = {
  nameAr: string
  name: string
  streetAr: string
  street: string
  buildingNumber: string
  district: string
  landmarkAr: string
  landmark: string
  floorsAbove: string
  floorsBelow: string
  lat: string
  lng: string
}

const text = (v: string | null | undefined) => v ?? ''
const numText = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v)

function draftOf(
  b?: BuildingRow,
  start?: { lat?: string; lng?: string },
): Draft {
  return {
    nameAr: text(b?.nameAr),
    name: text(b?.name),
    streetAr: text(b?.streetAr),
    street: text(b?.street),
    buildingNumber: text(b?.buildingNumber),
    district: text(b?.district),
    landmarkAr: text(b?.landmarkAr),
    landmark: text(b?.landmark),
    floorsAbove: numText(b?.floorsAbove),
    floorsBelow: numText(b?.floorsBelow),
    lat: b ? String(b.lat) : (start?.lat ?? ''),
    lng: b ? String(b.lng) : (start?.lng ?? ''),
  }
}

/** A whole number in `min..max` from typed text, or null when blank. NaN = not valid. */
function wholeNumber(
  textValue: string,
  min: number,
  max: number,
): number | null {
  if (textValue.trim() === '') return null
  const n = parseNumber(textValue)
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN
}

/**
 * Create a building, or edit the details of one (the "Details" section of
 * its page). The point is set on a map or typed (PinPicker); accuracy is never sent: a point
 * typed here is an ADMIN_PIN. Creating within 25 m of another building asks
 * first (409 NEARBY_BUILDINGS): open the existing one, or send `confirmNew`.
 */
export function BuildingForm({
  building,
  entrances = [],
  start,
}: {
  building?: BuildingRow
  entrances?: Entrance[]
  /** Create only: a prefilled point (from the place form's "new building" link). */
  start?: { lat?: string; lng?: string }
}) {
  const t = useTranslations('buildings.form')
  const tn = useTranslations('buildings')
  const locale = useLocale()
  const router = useRouter()
  const toast = useToast()
  const isEdit = Boolean(building)
  const [draft, setDraft] = useState<Draft>(() => draftOf(building, start))
  const [pending, setPending] = useState(false)
  const [pinBlocked, setPinBlocked] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const [invalid, setInvalid] = useState<Partial<Record<keyof Draft, boolean>>>(
    {},
  )
  const [candidates, setCandidates] = useState<BuildingCandidate[]>([])
  // Nearby buildings for the typed point (create only), before anything is sent.
  const [fetchedNearby, setNearby] = useState<BuildingCandidate[]>([])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setInvalid((i) => ({ ...i, [key]: false }))
    setCandidates([])
  }

  const point = parsePoint(draft.lat, draft.lng)
  const pointKey = point ? `${point.lat},${point.lng}` : ''
  useEffect(() => {
    if (isEdit || !point) return
    let stale = false
    const id = setTimeout(async () => {
      const res = await nearbyBuildings(point.lat, point.lng, 25)
      if (!stale) setNearby(res.ok ? res.items : [])
    }, 500)
    return () => {
      stale = true
      clearTimeout(id)
    }
  }, [pointKey, isEdit]) // eslint-disable-line react-hooks/exhaustive-deps
  // Nothing to show in edit mode or without a point (derived, not reset in the effect).
  const nearby = isEdit || !point ? [] : fetchedNearby

  const submit = async (confirmNew = false) => {
    const floorsAbove = wholeNumber(draft.floorsAbove, 0, 200)
    const floorsBelow = wholeNumber(draft.floorsBelow, 0, 10)
    const problems = {
      lat: !point,
      lng: !point,
      floorsAbove: Number.isNaN(floorsAbove),
      floorsBelow: Number.isNaN(floorsBelow),
    }
    setInvalid(problems)
    if (Object.values(problems).some(Boolean) || !point) return
    setPending(true)
    setError(false)
    const body = {
      // Blank clears (the API turns it into null).
      nameAr: draft.nameAr.trim(),
      name: draft.name.trim(),
      streetAr: draft.streetAr.trim(),
      street: draft.street.trim(),
      buildingNumber: draft.buildingNumber.trim(),
      district: draft.district.trim(),
      landmarkAr: draft.landmarkAr.trim(),
      landmark: draft.landmark.trim(),
      floorsAbove,
      floorsBelow,
      lat: point.lat,
      lng: point.lng,
      ...(!isEdit && confirmNew && { confirmNew: true }),
    }
    const result = building
      ? await updateBuilding(building.id, body)
      : await createBuilding(body)
    setPending(false)
    if (!result.ok) {
      if (result.code === 'NEARBY_BUILDINGS' && result.candidates) {
        setCandidates(result.candidates)
        return
      }
      setError(
        result.code === 'BUILDING_AREA_HAS_PLACES'
          ? tn('errors.BUILDING_AREA_HAS_PLACES')
          : result.message,
      )
      return
    }
    toast({ title: t(isEdit ? 'saved' : 'created'), tone: 'success' })
    if (!isEdit) router.push(`/entry/buildings/${result.id}`)
    else router.refresh()
  }

  const err = (key: keyof Draft, message: string) =>
    invalid[key] ? message : undefined
  const showHint = !hasIdentity(draft)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit(false)
      }}
      className="space-y-5"
      noValidate
    >
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Field label={t('nameAr')}>
          <Input
            value={draft.nameAr}
            onChange={(e) => set('nameAr', e.target.value)}
            maxLength={120}
            dir="rtl"
          />
        </Field>
        <Field label={t('name')}>
          <Input
            value={draft.name}
            onChange={(e) => set('name', e.target.value)}
            maxLength={120}
            ltr
          />
        </Field>
        <Field label={t('streetAr')}>
          <Input
            value={draft.streetAr}
            onChange={(e) => set('streetAr', e.target.value)}
            maxLength={120}
            dir="rtl"
          />
        </Field>
        <Field label={t('street')}>
          <Input
            value={draft.street}
            onChange={(e) => set('street', e.target.value)}
            maxLength={120}
            ltr
          />
        </Field>
        <Field label={t('buildingNumber')}>
          <Input
            value={draft.buildingNumber}
            onChange={(e) => set('buildingNumber', e.target.value)}
            maxLength={20}
          />
        </Field>
        <Field label={t('district')}>
          <Input
            value={draft.district}
            onChange={(e) => set('district', e.target.value)}
            maxLength={120}
          />
        </Field>
        <Field label={t('landmarkAr')}>
          <Input
            value={draft.landmarkAr}
            onChange={(e) => set('landmarkAr', e.target.value)}
            maxLength={120}
            dir="rtl"
          />
        </Field>
        <Field label={t('landmark')}>
          <Input
            value={draft.landmark}
            onChange={(e) => set('landmark', e.target.value)}
            maxLength={120}
            ltr
          />
        </Field>
        <Field
          label={t('floorsAbove')}
          error={err('floorsAbove', t('floorsAboveInvalid'))}
        >
          <Input
            value={draft.floorsAbove}
            onChange={(e) => set('floorsAbove', e.target.value)}
            inputMode="numeric"
            ltr
          />
        </Field>
        <Field
          label={t('floorsBelow')}
          error={err('floorsBelow', t('floorsBelowInvalid'))}
        >
          <Input
            value={draft.floorsBelow}
            onChange={(e) => set('floorsBelow', e.target.value)}
            inputMode="numeric"
            ltr
          />
        </Field>
      </div>
      {showHint && (
        <p className="text-[13px] leading-5 text-ink-2">{t('identityHint')}</p>
      )}

      <PinPicker
        lat={draft.lat}
        lng={draft.lng}
        onChange={(p) => setDraft((d) => ({ ...d, ...p }))}
        invalid={{ lat: invalid.lat, lng: invalid.lng }}
        savedPoint={building ? { lat: building.lat, lng: building.lng } : null}
        reference={entrances.map((e) => ({ id: e.id, lat: e.lat, lng: e.lng }))}
        onBlockedChange={setPinBlocked}
      />

      {!isEdit && nearby.length > 0 && candidates.length === 0 && (
        <section aria-label={tn('nearby.title')} className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">
            {tn('nearby.title')}
          </h3>
          <p className="text-[13px] text-ink-2">{tn('nearby.hint')}</p>
          <NearbyList items={nearby} />
        </section>
      )}

      {candidates.length > 0 && (
        <section
          role="alert"
          className="space-y-3 rounded-md border border-closing-soon/40 bg-closing-soon-soft p-4"
        >
          <h3 className="text-sm font-bold text-ink">{t('duplicateTitle')}</h3>
          <p className="text-sm text-ink-2">{t('duplicateBody')}</p>
          <ul className="space-y-2">
            {candidates.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface px-3 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="font-semibold text-ink">
                    {buildingTitle(c, locale, tn('unnamed'))}
                  </span>
                  {addressLine(c, locale) && (
                    <span className="block text-[13px] text-ink-2">
                      {addressLine(c, locale)}
                    </span>
                  )}
                  <span className="block text-[13px] text-ink-2">
                    {tn('nearby.metres', { value: Math.round(c.distanceM) })}
                  </span>
                </span>
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/entry/buildings/${c.id}`}>
                    {t('openExisting')}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              loading={pending}
              onClick={() => void submit(true)}
            >
              {t('differentBuilding')}
            </Button>
          </div>
        </section>
      )}

      {error !== false && <InlineAlert>{error ?? t('error')}</InlineAlert>}
      <Button type="submit" loading={pending} disabled={pinBlocked}>
        {pending ? t('saving') : t(isEdit ? 'save' : 'create')}
      </Button>
    </form>
  )
}
