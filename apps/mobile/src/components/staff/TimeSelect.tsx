import { TIME_SLOTS, timeLabel } from '@/lib/hoursForm'
import { FieldSelect } from './FieldSelect'
import { useLocale } from '@hawaleak/i18n'
import { useStaffStrings } from '@/i18n/staff'

interface TimeSelectProps {
  label: string
  value: number
  onChange: (min: number) => void
  /** Offer 12:00 ص as end-of-day (1440) instead of start (0). */
  closing?: boolean
  /** Dense rows: only the time shows (the label stays for screen readers). */
  compact?: boolean
}

const CLOSING_SLOTS = [...TIME_SLOTS.slice(1), 1440]

/** Half-hour time picker in a Sheet. */
export function TimeSelect({ label, value, onChange, closing, compact }: TimeSelectProps) {
  const { locale } = useLocale()
  const t = useStaffStrings().hours
  return (
    <FieldSelect
      label={label}
      compact={compact}
      value={value}
      options={closing ? CLOSING_SLOTS : TIME_SLOTS}
      format={(m) =>
        closing && m === 1440 ? t.midnight({ time: timeLabel(m, locale) }) : timeLabel(m, locale)
      }
      onChange={onChange}
    />
  )
}
