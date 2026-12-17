import { StyleSheet, Switch, View } from 'react-native'
import { Chip, SegmentedControl, Text } from '@/components/ui'
import {
  WEEK,
  pastMidnight,
  type HoursForm,
  type Interval,
} from '@/lib/hoursForm'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { TimeSelect } from './TimeSelect'
import { useStaffStrings } from '@/i18n/staff'


const DEFAULT_INTERVAL: Interval = { opens: 9 * 60, closes: 23 * 60 }

/** Structured opening hours, asked as people answer: "من كام لكام؟ وبتقفلوا يوم إيه؟" */
export function HoursEditor({
  value,
  onChange,
}: {
  value: HoursForm
  onChange: (v: HoursForm) => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const h = useStaffStrings().hours
  const modes = [
    { value: 'same', label: h.same },
    { value: 'perDay', label: h.perDay },
    { value: 'always', label: h.always },
  ] as const

  const switchMode = (mode: HoursForm['mode']) => {
    if (mode === value.mode) return
    const base = value.mode === 'same' ? value.interval : DEFAULT_INTERVAL
    if (mode === 'always') onChange({ mode })
    else if (mode === 'same') onChange({ mode, interval: base, closedDays: [] })
    else
      onChange({
        mode,
        days: Object.fromEntries(WEEK.map((w) => [w.day, { ...base }])),
      })
  }

  return (
    <View style={styles.wrap}>
      <SegmentedControl options={modes} value={value.mode} onChange={switchMode} />

      {value.mode === 'same' ? (
        <>
          <IntervalRow
            interval={value.interval}
            onChange={(interval) => onChange({ ...value, interval })}
          />
          <Text variant="label" color="ink2">
            {h.dayOff}
          </Text>
          <View style={styles.days}>
            {WEEK.map(({ day, label }) => {
              const off = value.closedDays.includes(day)
              return (
                <Chip
                  key={day}
                  label={label}
                  selected={off}
                  onPress={() =>
                    onChange({
                      ...value,
                      closedDays: off
                        ? value.closedDays.filter((d) => d !== day)
                        : [...value.closedDays, day],
                    })
                  }
                />
              )
            })}
          </View>
        </>
      ) : null}

      {value.mode === 'perDay' ? (
        <View style={styles.group}>
          {WEEK.map(({ day, label }, i) => {
            const interval = value.days[day]
            const setDay = (next: Interval | null) =>
              onChange({ ...value, days: { ...value.days, [day]: next } })
            return (
              <View
                key={day}
                testID={`hours-day-${day}`}
                style={[styles.dayRow, i > 0 && styles.separated]}
              >
                <Text variant="bodyLarge" style={styles.dayName} numberOfLines={1}>
                  {label}
                </Text>
                {interval ? (
                  <View style={styles.fields}>
                    <TimeSelect
                      label={h.dayOpens({ day: label })}
                      compact
                      value={interval.opens}
                      onChange={(opens) => setDay({ ...interval, opens })}
                    />
                    <TimeSelect
                      label={h.dayCloses({ day: label })}
                      compact
                      closing
                      value={interval.closes}
                      onChange={(closes) => setDay({ ...interval, closes })}
                    />
                  </View>
                ) : (
                  <Text variant="body" color="ink3" style={styles.closed}>
                    {h.closed}
                  </Text>
                )}
                <Switch
                  accessibilityLabel={h.dayOpenA11y({ day: label })}
                  value={!!interval}
                  onValueChange={(on) => setDay(on ? { ...DEFAULT_INTERVAL } : null)}
                  trackColor={{ true: colors.open, false: colors.surface3 }}
                  thumbColor={colors.knob}
                />
              </View>
            )
          })}
        </View>
      ) : null}

      {value.mode === 'always' ? (
        <Text variant="bodyLarge" color="ink2">
          {h.allDay}
        </Text>
      ) : null}
    </View>
  )
}

function IntervalRow({
  interval,
  onChange,
}: {
  interval: Interval
  onChange: (i: Interval) => void
}) {
  const styles = useThemedStyles(makeStyles)
  const h = useStaffStrings().hours
  return (
    <View style={styles.interval}>
      <View style={styles.pair}>
        <TimeSelect
          label={h.opens}
          value={interval.opens}
          onChange={(opens) => onChange({ ...interval, opens })}
        />
        <TimeSelect
          label={h.closes}
          closing
          value={interval.closes}
          onChange={(closes) => onChange({ ...interval, closes })}
        />
      </View>
      {pastMidnight(interval) ? (
        <Text variant="caption" color="ink2">
          {h.pastMidnight}
        </Text>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { gap: space.md },
    days: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    group: {},
    dayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
    },
    dayName: { width: 64 },
    fields: { flex: 1, flexDirection: 'row', gap: space.sm },
    closed: { flex: 1 },
    separated: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.separator,
    },
    interval: { gap: space.xs },
    pair: { flexDirection: 'row', gap: space.sm },
  })
