'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { ChangeSource, PlaceChange } from '@hawaleak/types'
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from '@hawaleak/ui'
import { Link, useRouter } from '@/i18n/navigation'
import { ackChange, revertChange } from '@/lib/actions/changes'
import { InlineAlert } from '../ui/InlineAlert'
import { useConfirm } from '../ui/useConfirm'
import { ChangeValue } from './ChangeValue'

const SOURCE_TONE: Record<
  ChangeSource,
  'brand' | 'info' | 'warning' | 'neutral'
> = {
  OWNER: 'warning',
  STAFF: 'brand',
  COLLECTOR: 'info',
  SYSTEM: 'neutral',
}

/** Columns that have a label in admin.changes.fields; anything else shows its name. */
const LABELLED = new Set([
  'created',
  'name',
  'nameAr',
  'phone',
  'whatsapp',
  'instagram',
  'facebook',
  'coverImage',
  'images',
  'videoUrl',
  'menuUrl',
  'offerings',
  'hasDelivery',
  'address',
  'addressAr',
  'street',
  'streetAr',
  'buildingNumber',
  'landmark',
  'landmarkAr',
  'accessNotes',
  'accessNotesAr',
  'district',
  'lat',
  'lng',
  'categoryId',
  'areaId',
  'buildingId',
  'floorId',
  'unitId',
  'entranceId',
  'hours',
  'verifiedAt',
  'statusOverride',
  'overrideUntil',
  'notes',
  'entryStatus',
])

export interface ChangeLogTableProps {
  changes: PlaceChange[]
  /** Attribute key → label, for `attributes.<key>` rows (place history). */
  attributeLabels?: Record<string, string>
  /** Review queue: a column with the place, linked. */
  showPlace?: boolean
}

/**
 * The place change log (M1.4): when, who, which field, old → new, and for
 * ADMIN a revert (behind a confirmation) and, for owner phone changes, an
 * acknowledgement.
 */
export function ChangeLogTable({
  changes,
  attributeLabels = {},
  showPlace = false,
}: ChangeLogTableProps) {
  const t = useTranslations('admin.changes')
  const locale = useLocale()
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const when = new Intl.DateTimeFormat(
    locale === 'ar' ? 'ar-EG-u-nu-latn-ca-gregory' : 'en-GB-u-nu-latn',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
    },
  )

  const fieldLabel = (field: string) => {
    if (field.startsWith('attributes.')) {
      const key = field.slice('attributes.'.length)
      return attributeLabels[key] ?? key
    }
    if (field.startsWith('practice:')) return t('fields.practice')
    return LABELLED.has(field) ? t(`fields.${field}` as Parameters<typeof t>[0]) : field
  }
  const who = (c: PlaceChange) => c.actor?.email ?? c.actor?.phone ?? null

  const run = async (c: PlaceChange, kind: 'revert' | 'ack') => {
    if (kind === 'revert') {
      const ok = await confirm({
        title: t('confirmRevertTitle', { field: fieldLabel(c.field) }),
        description: t('confirmRevert'),
        confirmLabel: t('revert'),
        destructive: true,
      })
      if (!ok) return
    }
    setBusy(c.id)
    setError(null)
    const result =
      kind === 'revert' ? await revertChange(c.id) : await ackChange(c.id)
    setBusy(null)
    if (!result.ok) {
      // The API's reasons are English; the two expected refusals get our own words.
      setError(
        result.conflict
          ? t('conflict')
          : kind === 'revert' && result.message
            ? t('notRevertible')
            : t('error'),
      )
      return
    }
    toast({
      title: t(kind === 'revert' ? 'reverted' : 'acked'),
      tone: 'success',
    })
    router.refresh()
  }

  return (
    <div className="space-y-3">
      {error && <InlineAlert>{error}</InlineAlert>}
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{t('table.when')}</TableHead>
            {showPlace && <TableHead>{t('table.place')}</TableHead>}
            <TableHead>{t('table.by')}</TableHead>
            <TableHead>{t('table.field')}</TableHead>
            <TableHead>{t('table.from')}</TableHead>
            <TableHead>{t('table.to')}</TableHead>
            <TableHead>
              <span className="sr-only">{t('table.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {changes.map((c) => {
            const reverted = !!c.revertedAt
            return (
              <TableRow
                key={c.id}
                className={reverted ? 'opacity-70' : undefined}
              >
                <TableCell className="whitespace-nowrap text-ink-2">
                  {when.format(new Date(c.createdAt))}
                </TableCell>
                {showPlace && (
                  <TableCell className="min-w-40">
                    {c.place ? (
                      <Link
                        href={`/entry/places/${c.place.id}/history`}
                        className="font-semibold text-ink hover:text-brand-text hover:underline"
                      >
                        {(locale === 'ar' && c.place.nameAr) || c.place.name}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                )}
                <TableCell>
                  <Badge tone={SOURCE_TONE[c.source]}>
                    {t(`source.${c.source}`)}
                  </Badge>
                  {who(c) && (
                    <span
                      dir="ltr"
                      className="mt-1 block whitespace-nowrap text-[13px] text-ink-2"
                    >
                      {who(c)}
                    </span>
                  )}
                </TableCell>
                <TableCell className="font-medium">
                  {fieldLabel(c.field)}
                </TableCell>
                <TableCell className="max-w-64">
                  <ChangeValue field={c.field} value={c.oldValue} />
                </TableCell>
                <TableCell className="max-w-64">
                  <ChangeValue field={c.field} value={c.newValue} />
                </TableCell>
                <TableCell className="min-w-44">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {reverted && (
                      <Badge tone="neutral">
                        {t('revertedOn', {
                          date: when.format(new Date(c.revertedAt!)),
                        })}
                      </Badge>
                    )}
                    {c.needsReview && (
                      <Badge tone="warning">{t('needsReview')}</Badge>
                    )}
                    {c.needsReview && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === c.id}
                        onClick={() => run(c, 'ack')}
                      >
                        {t('ack')}
                      </Button>
                    )}
                    {c.revertible && (
                      <Button
                        size="sm"
                        variant="destructive"
                        loading={busy === c.id}
                        onClick={() => run(c, 'revert')}
                      >
                        {t('revert')}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {dialog}
    </div>
  )
}
