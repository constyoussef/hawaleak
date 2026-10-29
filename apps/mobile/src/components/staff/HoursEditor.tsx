import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { FONT, radius, useTheme, useThemedStyles, type Theme } from '@/theme'
import {
  WEEK,
  pastMidnight,
  type HoursForm,
  type Interval,
} from '@/lib/hoursForm'
import { TimeSelect } from './TimeSelect'

const MODES: { mode: HoursForm['mode']; label: string }[] = [
  { mode: 'same', label: 'نفس المواعيد كل يوم' },
  { mode: 'perDay', label: 'مختلفة حسب اليوم' },
  { mode: 'always', label: '24 ساعة' },
]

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
    const base: Interval =
      value.mode === 'same'
        ? value.interval
        : { opens: 9 * 60, closes: 23 * 60 }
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
      <View style={styles.segments}>
        {MODES.map((m) => (
          <TouchableOpacity
            key={m.mode}
            style={[styles.segment, value.mode === m.mode && styles.segmentOn]}
            onPress={() => switchMode(m.mode)}
          >
            <Text
              style={[
                styles.segmentText,
                value.mode === m.mode && styles.segmentTextOn,
              ]}
            >
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {value.mode === 'same' && (
        <>
          <IntervalRow
            interval={value.interval}
            onChange={(interval) => onChange({ ...value, interval })}
          />
          <Text style={styles.caption}>يوم الإجازة (لو فيه)</Text>
          <View style={styles.days}>
            {WEEK.map(({ day, label }) => {
              const off = value.closedDays.includes(day)
              return (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.day,
                    off && { backgroundColor: colors.danger },
                  ]}
                  onPress={() =>
                    onChange({
                      ...value,
                      closedDays: off
                        ? value.closedDays.filter((d) => d !== day)
                        : [...value.closedDays, day],
                    })
                  }
                >
                  <Text
                    style={[styles.dayText, off && { color: colors.onBrand }]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </>
      )}

      {value.mode === 'perDay' &&
        WEEK.map(({ day, label }) => {
          const interval = value.days[day]
          return (
            <View key={day} style={styles.perDayRow}>
              <TouchableOpacity
                style={[
                  styles.dayLabel,
                  !interval && { backgroundColor: colors.danger },
                ]}
                onPress={() =>
                  onChange({
                    ...value,
                    days: {
                      ...value.days,
                      [day]: interval
                        ? null
                        : { opens: 9 * 60, closes: 23 * 60 },
                    },
                  })
                }
              >
                <Text
                  style={[
                    styles.dayText,
                    !interval && { color: colors.onBrand },
                  ]}
                >
                  {label}
                </Text>
                <Text
                  style={[
                    styles.dayHint,
                    !interval && { color: colors.onBrand },
                  ]}
                >
                  {interval ? 'فاتح' : 'إجازة'}
                </Text>
              </TouchableOpacity>
              {interval ? (
                <IntervalRow
                  interval={interval}
                  onChange={(i) =>
                    onChange({ ...value, days: { ...value.days, [day]: i } })
                  }
                />
              ) : (
                <View style={{ flex: 1 }} />
              )}
            </View>
          )
        })}

      {value.mode === 'always' && (
        <Text style={styles.caption}>فاتح طول اليوم، كل الأيام.</Text>
      )}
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
    <View style={{ flex: 1, gap: 4 }}>
      <View style={styles.intervalRow}>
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
      {pastMidnight(interval) && (
        <Text style={styles.caption}>بيقفل بعد نص الليل</Text>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { gap: 10 },
    segments: { flexDirection: 'row', gap: 6 },
    segment: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    segmentOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
    segmentText: {
      color: t.colors.ink2,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 12,
      textAlign: 'center',
    },
    segmentTextOn: { color: t.colors.onBrand },
    intervalRow: { flexDirection: 'row', gap: 8 },
    caption: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 12,
    },
    days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    day: {
      minHeight: 40,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    dayText: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    perDayRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    dayLabel: {
      width: 78,
      minHeight: 52,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    dayHint: {
      color: t.colors.ink3,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 11,
    },
  })
