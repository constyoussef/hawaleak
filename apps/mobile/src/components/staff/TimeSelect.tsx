import { OptionSelect } from '@/components/forms/OptionSelect'
import { TIME_SLOTS, timeLabel } from '@/lib/hoursForm'

interface TimeSelectProps {
  label: string
  value: number
  onChange: (min: number) => void
  /** Offer 12:00 ص as end-of-day (1440) instead of start (0). */
  closing?: boolean
}

const CLOSING_SLOTS = [...TIME_SLOTS.slice(1), 1440]

/** Half-hour time picker in a Sheet. */
export function TimeSelect({ label, value, onChange, closing }: TimeSelectProps) {
  return (
    <OptionSelect
      label={label}
      value={value}
      options={closing ? CLOSING_SLOTS : TIME_SLOTS}
      format={(m) =>
        closing && m === 1440 ? `${timeLabel(m)} (نص الليل)` : timeLabel(m)
      }
      onChange={onChange}
    />
  )
}
