import { StyleSheet, Switch, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { useBranchText } from '@/i18n/branch'
import { AppText, Chip, SegmentedControl } from '@/components/ui'
import {
  WEEK,
  weekDays,
  pastMidnight,
  type HoursForm,
  type Interval,
} from '@/lib/hoursForm'
import { space, useTheme } from '@/theme'
import { TimeSelect } from './TimeSelect'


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
  const { locale } = useLocale()
  const b = useBranchText()
  const t = b.hoursEditor
  const week = weekDays(locale)
  const MODES = [
    { value: 'same', label: t.same },
    { value: 'perDay', label: t.perDay },
    { value: 'always', label: t.always },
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
      <SegmentedControl options={MODES} value={value.mode} onChange={switchMode} />

      {value.mode === 'same' ? (
        <>
          <IntervalRow
            interval={value.interval}
            onChange={(interval) => onChange({ ...value, interval })}
          />
          <AppText variant="label" tone="ink2">
            {t.dayOff}
          </AppText>
          <View style={styles.days}>
            {week.map(({ day, label }) => {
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
          {week.map(({ day, label }, i) => {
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
                      label={t.dayOpens({ day: label })}
                      compact
                      value={interval.opens}
                      onChange={(opens) => setDay({ ...interval, opens })}
                    />
                    <TimeSelect
                      label={t.dayCloses({ day: label })}
                      compact
                      closing
                      value={interval.closes}
                      onChange={(closes) => setDay({ ...interval, closes })}
                    />
                  </View>
                ) : (
                  <AppText variant="body" tone="ink3" style={styles.closed}>
                    {b.common.closed}
                  </AppText>
                )}
                <Switch
                  accessibilityLabel={t.dayOpen({ day: label })}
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
          {t.allDayEveryDay}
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
  const b = useBranchText()
  return (
    <View style={styles.interval}>
      <View style={styles.pair}>
        <TimeSelect
          label={b.common.opens}
          value={interval.opens}
          onChange={(opens) => onChange({ ...interval, opens })}
        />
        <TimeSelect
          label={b.common.closes}
          closing
          value={interval.closes}
          onChange={(closes) => onChange({ ...interval, closes })}
        />
      </View>
      {pastMidnight(interval) ? (
        <AppText variant="caption" tone="ink2">
          {b.hoursEditor.pastMidnight}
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
