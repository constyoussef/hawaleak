import { StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { DoctorPracticeInfo } from '@hawaleak/types'
import { FONT, useTheme, useThemedStyles, type Theme } from '@/theme'
import { todayLine, type TodayTone } from '@/lib/doctors'

const ICONS: Record<TodayTone, keyof typeof Ionicons.glyphMap> = {
  now: 'checkmark-circle',
  today: 'time',
  other: 'calendar-outline',
  unknown: 'help-circle-outline',
}

/** "بيكشف دلوقتي · لحد 9 م": icon + text, never colour alone. */
export function TodayLine({
  practice,
  large = false,
}: {
  practice: Pick<DoctorPracticeInfo, 'status' | 'today' | 'hours'>
  large?: boolean
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { text, tone } = todayLine(practice)
  const color =
    tone === 'now'
      ? colors.success
      : tone === 'today'
        ? colors.accent
        : tone === 'other'
          ? colors.ink2
          : colors.ink3
  return (
    <View style={styles.row}>
      <Ionicons name={ICONS[tone]} size={large ? 18 : 14} color={color} />
      <Text
        style={[styles.text, large && styles.large, { color }]}
        numberOfLines={large ? 2 : 1}
      >
        {text}
      </Text>
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    text: {
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
      flexShrink: 1,
    },
    large: { fontSize: 15 },
  })
