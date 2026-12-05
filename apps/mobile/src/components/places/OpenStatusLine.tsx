import { StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { OpenStatus } from '@hawaleak/types'
import { FONT, useTheme, useThemedStyles, type Theme } from '@/theme'
import { openStatusLabel, type OpenTone } from '@/lib/format'

const ICONS: Record<OpenTone, keyof typeof Ionicons.glyphMap> = {
  open: 'checkmark-circle',
  closingSoon: 'time',
  closed: 'close-circle-outline',
  unknown: 'help-circle-outline',
}

/** "فاتح · يقفل 2:00 ص" — icon + text, never colour alone. */
export function OpenStatusLine({
  status,
  large = false,
}: {
  status: OpenStatus | null | undefined
  large?: boolean
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { text, tone } = openStatusLabel(status)
  const color =
    tone === 'open'
      ? colors.open
      : tone === 'closingSoon'
        ? colors.closingSoon
        : tone === 'closed'
          ? colors.closed
          : colors.ink3

  return (
    <View style={styles.row}>
      <Ionicons name={ICONS[tone]} size={large ? 18 : 14} color={color} />
      <Text
        style={[styles.text, large && styles.large, { color }]}
        numberOfLines={1}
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
