import { useLocale } from '@hawaleak/i18n'
import { FieldSelect } from '@/components/ui'
import { cairoDayKey } from '@/lib/ownerStatus'
import { dayLabel, dayOptions } from '@/lib/ownerHours'

/** Day picker in a Sheet: the coming days, no native picker needed. */
export function DateSelect({
  label,
  value,
  onChange,
  from,
}: {
  label: string
  value: string
  onChange: (key: string) => void
  /** First selectable day (YYYY-MM-DD); defaults to today in Cairo. */
  from?: string
}) {
  const { locale } = useLocale()
  const days = dayOptions(from ?? cairoDayKey(new Date()))
  // An existing exception may start before the list does; keep it visible.
  const options = days.includes(value) || !value ? days : [value, ...days]
  return (
    <FieldSelect
      label={label}
      value={value || null}
      options={options}
      format={(key) => dayLabel(key, locale)}
      onChange={onChange}
    />
  )
}
