import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PublicPlace } from '@hawaleak/types'
import { AppText } from '@/components/ui'
import { cairoDay } from '@/lib/format'
import { WEEK, dayHoursLabel } from '@/lib/hoursForm'
import { usePlaceStrings } from '@/i18n/place'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Today (highlighted) and tomorrow; "All week days" expands the whole week. */
export function HoursSection({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const t = usePlaceStrings()
  const [expanded, setExpanded] = useState(false)
  const today = cairoDay(new Date()).weekday
  const tomorrow = (today + 1) % 7

  if (place.hours.length === 0) {
    return (
      <View style={styles.hour}>
        <AppText variant="body" style={styles.label}>
          {t.hoursUnavailable}
        </AppText>
        {place.openHours ? (
          <AppText variant="body" color="ink2">
            {place.openHours}
          </AppText>
        ) : null}
      </View>
    )
  }

  const dayLabel = (day: number, label: string) =>
    day === today
      ? t.todayWithDay({ day: label })
      : day === tomorrow
        ? t.tomorrowWithDay({ day: label })
        : label
  // Compact view: today first, then tomorrow. Expanded: the whole week.
  const ordered = expanded
    ? WEEK
    : [today, tomorrow].flatMap((d) => WEEK.filter((w) => w.day === d))

  return (
    <View>
      {ordered.map(({ day, label }, i) => {
        const hours = dayHoursLabel(place.hours, day)
        // Closed is a day with no opening rows; the label's wording never decides it.
        const closed = !place.hours.some((r) => r.weekday === day)
        return (
          <View key={day} style={[styles.hour, i > 0 && styles.rule]}>
            <AppText
              variant={day === today ? 'headline' : 'body'}
              style={styles.label}
            >
              {dayLabel(day, label)}
            </AppText>
            <AppText
              variant={day === today ? 'headline' : 'body'}
              color={closed ? 'ink3' : 'ink'}
            >
              {hours}
            </AppText>
          </View>
        )
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={styles.expand}
      >
        <AppText variant="label" color="brandText">
          {expanded ? t.hideHours : t.allWeekDays}
        </AppText>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.brandText}
        />
      </Pressable>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    label: { flex: 1 },
    hour: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 44,
      paddingVertical: space.sm,
    },
    rule: { borderTopWidth: 1, borderTopColor: t.colors.separator },
    expand: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: space.xs,
      minHeight: 44,
    },
  })
