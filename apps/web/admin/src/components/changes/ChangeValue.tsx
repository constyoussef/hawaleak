'use client'

import { useLocale, useTranslations } from 'next-intl'

type Schedule = {
  weekly: { weekday: number; opensMin: number; closesMin: number }[]
  exceptions: { startsOn: string; endsOn: string; closed: boolean }[]
}

const isSchedule = (v: unknown): v is Schedule =>
  !!v &&
  typeof v === 'object' &&
  Array.isArray((v as Schedule).weekly) &&
  Array.isArray((v as Schedule).exceptions)

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

const hhmm = (min: number) =>
  `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/**
 * A logged value, readable: "—" for empty, yes/no, dates in the locale,
 * schedules as one line per day, photos as a count.
 */
export function ChangeValue({
  field,
  value,
}: {
  field: string
  value: unknown
}) {
  const t = useTranslations('admin.changes.value')
  const locale = useLocale()
  const tag = locale === 'ar' ? 'ar-EG-u-nu-latn-ca-gregory' : 'en-GB-u-nu-latn'

  if (
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  ) {
    return <span className="text-ink-3">—</span>
  }
  if (typeof value === 'boolean') return <>{value ? t('yes') : t('no')}</>
  if (typeof value === 'number')
    return <span className="tabular-nums">{value}</span>
  if (typeof value === 'string') {
    if (ISO.test(value)) {
      return (
        <>
          {new Intl.DateTimeFormat(tag, {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(value))}
        </>
      )
    }
    if (field === 'statusOverride' && (value === 'OPEN' || value === 'CLOSED'))
      return <>{t(value === 'OPEN' ? 'open' : 'closed')}</>
    if (field === 'coverImage' || /^https?:\/\//.test(value)) {
      return (
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="break-all text-brand-text hover:underline"
        >
          {field === 'coverImage' ? t('photo') : value}
        </a>
      )
    }
    return (
      <span dir="auto" className="break-words">
        {value}
      </span>
    )
  }
  if (Array.isArray(value)) {
    if (field === 'images') return <>{t('photos', { count: value.length })}</>
    return (
      <span dir="auto">
        {value.map(String).join(locale === 'ar' ? '، ' : ', ')}
      </span>
    )
  }
  if (isSchedule(value)) {
    const day = new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      timeZone: 'UTC',
    })
    // 2023-01-01 was a Sunday (weekday 0).
    const dayName = (d: number) =>
      day.format(new Date(Date.UTC(2023, 0, 1 + d)))
    const byDay = new Map<number, string[]>()
    for (const r of value.weekly) {
      const span =
        r.opensMin === 0 && r.closesMin === 1440
          ? t('allDay')
          : `${hhmm(r.opensMin)}–${hhmm(r.closesMin)}`
      byDay.set(r.weekday, [...(byDay.get(r.weekday) ?? []), span])
    }
    return (
      <span className="block space-y-0.5 text-[13px]">
        {byDay.size === 0 ? (
          <span className="text-ink-3">{t('noHours')}</span>
        ) : null}
        {[...byDay.entries()].map(([d, spans]) => (
          <span key={d} className="block">
            <span className="text-ink-2">{dayName(d)}</span>{' '}
            <span dir="ltr" className="tabular-nums">
              {spans.join(', ')}
            </span>
          </span>
        ))}
        {value.exceptions.length > 0 && (
          <span className="block text-ink-2">
            {t('exceptions', { count: value.exceptions.length })}
          </span>
        )}
      </span>
    )
  }
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>
    if (field.startsWith('practice:')) {
      const hours = Array.isArray(o.hours) ? o.hours.length : 0
      return (
        <span className="block text-[13px]">
          {t('fee', {
            fee: o.fee === null || o.fee === undefined ? '—' : String(o.fee),
          })}
          <span className="block text-ink-2">
            {t('sessions', { count: hours })}
          </span>
        </span>
      )
    }
    if (field === 'created')
      return <span dir="auto">{String(o.nameAr || o.name || '')}</span>
    return (
      <code dir="ltr" className="break-all text-[12px]">
        {JSON.stringify(value)}
      </code>
    )
  }
  return <>{String(value)}</>
}
