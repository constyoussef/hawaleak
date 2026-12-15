'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Plus, Pencil, Star, Trash2 } from 'lucide-react'
import type { EntranceKind } from '@hawaleak/types'
import { Badge, Button, Field, Input, useToast } from '@hawaleak/ui'
import { useRouter } from '@/i18n/navigation'
import {
  createEntrance,
  deleteEntrance,
  updateEntrance,
} from '@/lib/actions/buildings'
import { parsePoint } from '@/lib/buildings/point'
import type { BlockingPlace, Entrance, LinkedPlace } from '@/lib/types/buildings'
import { checkboxClass, selectClass } from '../forms/fieldStyles'
import { InlineAlert } from '../ui/InlineAlert'
import { useConfirm } from '../ui/useConfirm'
import { BlockingPlaces } from './BlockingPlaces'
import { PinPicker } from '../map/PinPicker'

const KINDS: EntranceKind[] = ['MAIN', 'SIDE', 'BACK', 'SHOP_FRONT', 'OTHER']
type StepFree = 'unknown' | 'yes' | 'no'

const stepFreeOf = (v: boolean | null): StepFree =>
  v === null ? 'unknown' : v ? 'yes' : 'no'
const stepFreeValue = (v: StepFree): boolean | null =>
  v === 'unknown' ? null : v === 'yes'

type Draft = {
  kind: EntranceKind
  descriptionAr: string
  description: string
  stepFree: StepFree
  isPrimary: boolean
  lat: string
  lng: string
}

function EntranceForm({
  buildingId,
  entrance,
  start,
  others,
  firstOne,
  onDone,
}: {
  buildingId: string
  entrance?: Entrance
  start: { lat: number; lng: number }
  /** The building's other entrances, as reference points. */
  others: Entrance[]
  /** The building has no entrance yet: the first one is the primary one. */
  firstOne: boolean
  onDone: () => void
}) {
  const t = useTranslations('buildings.entrances')
  const tc = useTranslations('common')
  const toast = useToast()
  const router = useRouter()
  const [draft, setDraft] = useState<Draft>({
    kind: entrance?.kind ?? 'MAIN',
    descriptionAr: entrance?.descriptionAr ?? '',
    description: entrance?.description ?? '',
    stepFree: entrance ? stepFreeOf(entrance.stepFree) : 'unknown',
    isPrimary: entrance?.isPrimary ?? firstOne,
    lat: String(entrance?.lat ?? start.lat),
    lng: String(entrance?.lng ?? start.lng),
  })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const [badPoint, setBadPoint] = useState(false)
  const [pinBlocked, setPinBlocked] = useState(false)
  const point = parsePoint(draft.lat, draft.lng)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!point) return setBadPoint(true)
    setPending(true)
    setError(false)
    const body = {
      kind: draft.kind,
      descriptionAr: draft.descriptionAr.trim(),
      description: draft.description.trim(),
      stepFree: stepFreeValue(draft.stepFree),
      isPrimary: draft.isPrimary,
      lat: point.lat,
      lng: point.lng,
    }
    const result = entrance
      ? await updateEntrance(buildingId, entrance.id, body)
      : await createEntrance(buildingId, body)
    setPending(false)
    if (!result.ok) return setError(result.message)
    toast({ title: t(entrance ? 'saved' : 'added'), tone: 'success' })
    router.refresh()
    onDone()
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-md border border-separator bg-surface-2 p-4"
      noValidate
    >
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Field label={t('kind')}>
          <select
            value={draft.kind}
            onChange={(e) =>
              setDraft((d) => ({ ...d, kind: e.target.value as EntranceKind }))
            }
            className={selectClass}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('stepFree')}>
          <select
            value={draft.stepFree}
            onChange={(e) =>
              setDraft((d) => ({ ...d, stepFree: e.target.value as StepFree }))
            }
            className={selectClass}
          >
            <option value="unknown">{t('stepFreeStates.unknown')}</option>
            <option value="yes">{t('stepFreeStates.yes')}</option>
            <option value="no">{t('stepFreeStates.no')}</option>
          </select>
        </Field>
        <Field label={t('descriptionAr')}>
          <Input
            value={draft.descriptionAr}
            onChange={(e) =>
              setDraft((d) => ({ ...d, descriptionAr: e.target.value }))
            }
            maxLength={300}
            dir="rtl"
          />
        </Field>
        <Field label={t('description')}>
          <Input
            value={draft.description}
            onChange={(e) =>
              setDraft((d) => ({ ...d, description: e.target.value }))
            }
            maxLength={300}
            ltr
          />
        </Field>
      </div>
      <PinPicker
        idPrefix="entrance"
        savedPoint={entrance ? { lat: entrance.lat, lng: entrance.lng } : null}
        reference={[
          {
            id: 'building',
            lat: start.lat,
            lng: start.lng,
            label: t('buildingPoint'),
          },
          ...others.map((o) => ({ id: o.id, lat: o.lat, lng: o.lng })),
        ]}
        onBlockedChange={setPinBlocked}
        lat={draft.lat}
        lng={draft.lng}
        onChange={(p) => {
          setBadPoint(false)
          setDraft((d) => ({ ...d, ...p }))
        }}
        invalid={{ lat: badPoint, lng: badPoint }}
      />
      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          className={checkboxClass}
          checked={draft.isPrimary}
          onChange={(e) =>
            setDraft((d) => ({ ...d, isPrimary: e.target.checked }))
          }
        />
        {t('isPrimary')}
      </label>
      {error !== false && <InlineAlert>{error ?? t('error')}</InlineAlert>}
      <div className="flex gap-2">
        <Button type="submit" loading={pending} disabled={pinBlocked}>
          {t(entrance ? 'save' : 'add')}
        </Button>
        <Button type="button" variant="plain" onClick={onDone}>
          {tc('cancel')}
        </Button>
      </div>
    </form>
  )
}

/** Entrances: list, add, edit, delete and "make primary" (the API switches it atomically). */
export function EntrancesSection({
  buildingId,
  buildingPoint,
  entrances,
  places,
}: {
  buildingId: string
  buildingPoint: { lat: number; lng: number }
  entrances: Entrance[]
  places: LinkedPlace[]
}) {
  const t = useTranslations('buildings.entrances')
  const locale = useLocale()
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  // "new" | an entrance id | null
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{
    message: string | null
    blocking: BlockingPlace[]
  } | null>(null)

  const makePrimary = async (e: Entrance) => {
    setBusy(e.id)
    setError(null)
    const result = await updateEntrance(buildingId, e.id, { isPrimary: true })
    setBusy(null)
    if (!result.ok) return setError({ message: result.message, blocking: [] })
    toast({ title: t('primaryChanged'), tone: 'success' })
    router.refresh()
  }

  const remove = async (e: Entrance) => {
    const ok = await confirm({
      title: t('confirmDeleteTitle'),
      description: t('confirmDelete'),
      confirmLabel: t('delete'),
      destructive: true,
    })
    if (!ok) return
    setBusy(e.id)
    setError(null)
    const result = await deleteEntrance(buildingId, e.id)
    setBusy(null)
    if (!result.ok) {
      setError({
        message: result.code === 'ENTRANCE_IN_USE' ? null : result.message,
        blocking: result.conflict
          ? (result.places ?? places.filter((p) => p.entranceId === e.id))
          : [],
      })
      return
    }
    toast({ title: t('deleted'), tone: 'success' })
    router.refresh()
  }

  return (
    <div className="space-y-4">
      {error && (
        <InlineAlert>
          {error.message ?? t('inUse')}
          <BlockingPlaces places={error.blocking} />
        </InlineAlert>
      )}
      {entrances.length === 0 && editing !== 'new' && (
        <p className="text-sm text-ink-2">{t('empty')}</p>
      )}
      <ul className="space-y-3">
        {entrances.map((e) =>
          editing === e.id ? (
            <li key={e.id}>
              <EntranceForm
                buildingId={buildingId}
                entrance={e}
                start={buildingPoint}
                others={entrances.filter((o) => o.id !== e.id)}
                firstOne={false}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={e.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-separator px-4 py-3"
            >
              <div className="min-w-0 space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">
                    {t(`kinds.${e.kind}`)}
                  </span>
                  {e.isPrimary && <Badge tone="brand">{t('primary')}</Badge>}
                  <Badge
                    tone={
                      e.stepFree === null
                        ? 'neutral'
                        : e.stepFree
                          ? 'success'
                          : 'warning'
                    }
                  >
                    {t('stepFreeLabel', {
                      state: t(`stepFreeStates.${stepFreeOf(e.stepFree)}`),
                    })}
                  </Badge>
                </div>
                {(locale === 'ar'
                  ? e.descriptionAr || e.description
                  : e.description || e.descriptionAr) && (
                  <p className="text-ink-2">
                    {locale === 'ar'
                      ? e.descriptionAr || e.description
                      : e.description || e.descriptionAr}
                  </p>
                )}
                <p
                  dir="ltr"
                  className="text-start text-[13px] text-ink-3 tabular-nums"
                >
                  {e.lat}, {e.lng}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {!e.isPrimary && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={busy === e.id}
                    onClick={() => void makePrimary(e)}
                  >
                    <Star aria-hidden />
                    {t('makePrimary')}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="plain"
                  onClick={() => setEditing(e.id)}
                  aria-label={t('edit')}
                >
                  <Pencil aria-hidden />
                  {t('edit')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="plain"
                  loading={busy === e.id}
                  onClick={() => void remove(e)}
                  aria-label={t('delete')}
                >
                  <Trash2 aria-hidden />
                  {t('delete')}
                </Button>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === 'new' ? (
        <EntranceForm
          buildingId={buildingId}
          start={buildingPoint}
          others={entrances}
          firstOne={entrances.length === 0}
          onDone={() => setEditing(null)}
        />
      ) : (
        <Button
          type="button"
          variant="secondary"
          onClick={() => setEditing('new')}
        >
          <Plus aria-hidden />
          {t('add')}
        </Button>
      )}
      {dialog}
    </div>
  )
}
