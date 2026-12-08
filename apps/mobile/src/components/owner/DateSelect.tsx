import { OptionSelect } from '@/components/forms/OptionSelect'
import { cairoDay } from '@/lib/format'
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
  const days = dayOptions(from ?? cairoDay(new Date()).key)
  // An existing exception may start before the list does; keep it visible.
  const options = days.includes(value) || !value ? days : [value, ...days]
  return (
    <OptionSelect
      label={label}
      value={value || null}
      options={options}
      format={dayLabel}
      onChange={onChange}
    />
  )
}
