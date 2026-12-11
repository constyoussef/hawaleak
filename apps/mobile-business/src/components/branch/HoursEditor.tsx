import { StyleSheet, Switch, View } from 'react-native'
import { AppText, Chip, SegmentedControl } from '@/components/ui'
import {
  WEEK,
  pastMidnight,
  type HoursForm,
  type Interval,
} from '@/lib/hoursForm'
import { space, useTheme } from '@/theme'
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
  const styles = makeStyles(colors)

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
          <AppText variant="label" tone="ink2">
            يوم الإجازة (لو فيه)
          </AppText>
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
                <AppText variant="body" style={styles.dayName} numberOfLines={1}>
                  {label}
                </AppText>
                {interval ? (
                  <View style={styles.fields}>
                    <TimeSelect
                      label={`${label} بيفتح`}
                      compact
                      value={interval.opens}
                      onChange={(opens) => setDay({ ...interval, opens })}
                    />
                    <TimeSelect
                      label={`${label} بيقفل`}
                      compact
                      closing
                      value={interval.closes}
                      onChange={(closes) => setDay({ ...interval, closes })}
                    />
                  </View>
                ) : (
                  <AppText variant="body" tone="ink3" style={styles.closed}>
                    مقفول
                  </AppText>
                )}
                <Switch
                  accessibilityLabel={`${label} فاتح`}
                  value={!!interval}
                  onValueChange={(on) => setDay(on ? { ...DEFAULT_INTERVAL } : null)}
                  trackColor={{ true: colors.open, false: colors.surface3 }}
                  thumbColor={colors.onBrand}
                />
              </View>
            )
          })}
        </View>
      ) : null}

      {value.mode === 'always' ? (
        <AppText variant="body" tone="ink2">
          فاتح طول اليوم، كل الأيام.
        </AppText>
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
  const { colors } = useTheme()
  const styles = makeStyles(colors)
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
        <AppText variant="caption" tone="ink2">
          بيقفل بعد نص الليل
        </AppText>
      ) : null}
    </View>
  )
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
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
      borderTopColor: colors.separator,
    },
    interval: { gap: space.xs },
    pair: { flexDirection: 'row', gap: space.sm },
  })
