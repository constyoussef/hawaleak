import { StyleSheet, View } from 'react-native'
import type { OpenStatus } from '@hawaleak/types'
import { openStatusLabel, type OpenTone } from '@/lib/format'
import { space, useTheme } from '@/theme'
import { Text, type TextColor } from './Text'

export type StatusVariant = 'open' | 'closingSoon' | 'closed'

export interface StatusPillProps {
  status: OpenStatus | null | undefined
  /** Clock override (tests). */
  now?: Date
}

const toVariant = (tone: OpenTone): StatusVariant =>
  tone === 'unknown' ? 'closed' : tone

const TEXT: Record<StatusVariant, TextColor> = {
  open: 'open',
  closingSoon: 'closingSoon',
  closed: 'closed',
}

/** Mada status: an 8 dot (filled when open or closing soon, a hollow ring when closed) plus the "until when" words, all in the status colour. */
export function StatusPill({ status, now }: StatusPillProps) {
  const { colors } = useTheme()
  const { text, tone } = openStatusLabel(status, now)
  const variant = toVariant(tone)
  const color = colors[TEXT[variant]]
  return (
    <View
      accessibilityLabel={text}
      testID={`status-pill-${variant}`}
      style={styles.pill}
    >
      <View
        testID="status-dot"
        style={[
          styles.dot,
          variant === 'closed'
            ? { borderWidth: 2, borderColor: color, backgroundColor: 'transparent' }
            : { backgroundColor: color },
        ]}
      />
      <Text variant="label" color={TEXT[variant]} numberOfLines={1} dense style={styles.text}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm - 2,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flexShrink: 1 },
})
