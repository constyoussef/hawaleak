import { StyleSheet, Switch, View } from 'react-native'
import { Chip, SegmentedControl, Text } from '@/components/ui'
import {
  WEEK,
  pastMidnight,
  type HoursForm,
  type Interval,
} from '@/lib/hoursForm'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { TimeSelect } from './TimeSelect'

const MODES = [
  { value: 'same', label: 'نفس المواعيد' },
  { value: 'perDay', label: 'حسب اليوم' },
  { value: 'always', label: '24 ساعة' },
] as const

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
      <SegmentedControl options={MODES} value={value.mode} onChange={switchMode} />

      {value.mode === 'same' ? (
        <>
          <IntervalRow
            interval={value.interval}
            onChange={(interval) => onChange({ ...value, interval })}
          />
          <Text variant="label" color="ink2">
            يوم الإجازة (لو فيه)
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
                <View style={styles.dayHead}>
                  <Text variant="headline" style={styles.dayName}>
                    {label}
                  </Text>
                  <Text variant="caption" color={interval ? 'open' : 'closed'}>
                    {interval ? 'فاتح' : 'إجازة'}
                  </Text>
                  <Switch
                    accessibilityLabel={`${label} فاتح`}
                    value={!!interval}
                    onValueChange={(on) => setDay(on ? { ...DEFAULT_INTERVAL } : null)}
                    trackColor={{ true: colors.open, false: colors.surface3 }}
                  />
                </View>
                {interval ? <IntervalRow interval={interval} onChange={setDay} /> : null}
              </View>
            )
          })}
        </View>
      ) : null}

      {value.mode === 'always' ? (
        <Text variant="callout" color="ink2">
          فاتح طول اليوم، كل الأيام.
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
  return (
    <View style={styles.interval}>
      <View style={styles.pair}>
        <TimeSelect
          label="بيفتح"
          value={interval.opens}
          onChange={(opens) => onChange({ ...interval, opens })}
        />
        <TimeSelect
          label="بيقفل"
          closing
          value={interval.closes}
          onChange={(closes) => onChange({ ...interval, closes })}
        />
      </View>
      {pastMidnight(interval) ? (
        <Text variant="caption" color="ink2">
          بيقفل بعد نص الليل
        </Text>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { gap: space.md },
    days: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    group: {
      backgroundColor: t.colors.surface,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    dayRow: { padding: space.lg, gap: space.md },
    separated: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.separator,
    },
    dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
    dayName: { flex: 1 },
    interval: { gap: space.xs },
    pair: { flexDirection: 'row', gap: space.sm },
  })
