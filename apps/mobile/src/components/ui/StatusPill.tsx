import { StyleSheet, View } from 'react-native'
import type { OpenStatus } from '@hawaleak/types'
import { openStatusLabel, type OpenTone } from '@/lib/format'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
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

/** Open / closing soon / closed pill: dot (hollow when closed) plus the "until when" text. */
export function StatusPill({ status, now }: StatusPillProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { text, tone } = openStatusLabel(status, now)
  const variant = toVariant(tone)
  const color = colors[TEXT[variant]]
  return (
    <View
      accessibilityLabel={text}
      testID={`status-pill-${variant}`}
      style={[styles.pill, styles[variant]]}
    >
      <View
        testID="status-dot"
        style={[
          styles.dot,
          variant === 'closed'
            ? { borderWidth: 1.5, borderColor: color }
            : { backgroundColor: color },
        ]}
      />
      <Text variant="label" color={TEXT[variant]} numberOfLines={1} dense style={styles.text}>
        {text}
      </Text>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: space.sm - 1,
      paddingHorizontal: space.md,
      paddingVertical: space.xs + 1,
      borderRadius: radius.pill,
    },
    open: { backgroundColor: t.colors.openSoft },
    closingSoon: { backgroundColor: t.colors.closingSoonSoft },
    closed: { backgroundColor: t.colors.surface2 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    text: { flexShrink: 1 },
  })
