import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { DoctorPracticeInfo } from '@hawaleak/types'
import { Text, type TextColor } from '@/components/ui'
import { space, useTheme } from '@/theme'
import { todayLine, type TodayTone } from '@/lib/doctors'

const ICONS: Record<TodayTone, keyof typeof Ionicons.glyphMap> = {
  now: 'checkmark-circle',
  today: 'time',
  other: 'calendar-outline',
  unknown: 'help-circle-outline',
}

/** Open / neutral / closed (grey, never red): the doctor's answer for today. */
const TONE_COLOR: Record<TodayTone, TextColor> = {
  now: 'open',
  today: 'ink',
  other: 'closed',
  unknown: 'closed',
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
  const { text, tone } = todayLine(practice)
  const color = TONE_COLOR[tone]
  return (
    <View style={styles.row}>
      <Ionicons
        name={ICONS[tone]}
        size={large ? 18 : 16}
        color={colors[color]}
      />
      <Text
        variant={large ? 'headline' : 'label'}
        color={color}
        numberOfLines={large ? 2 : 1}
        style={styles.text}
      >
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  text: { flexShrink: 1 },
})
