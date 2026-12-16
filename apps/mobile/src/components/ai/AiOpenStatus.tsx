import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import type { OpenStatus } from '@hawaleak/types'
import { Text, type TextColor } from '@/components/ui'
import { openStatusLabel } from '@/lib/format'
import { space, useTheme } from '@/theme'
import { useAiMotion } from './motion'

const TEXT: Record<'open' | 'closingSoon' | 'closed', TextColor> = {
  open: 'open',
  closingSoon: 'closingSoon',
  closed: 'closed',
}

/** The StatusPill look (dot plus words, same wording) with a gentle halo pulsing around the dot of a place that is open now. */
export function AiOpenStatus({ status }: { status: OpenStatus | null }) {
  const { colors } = useTheme()
  const { reduced } = useAiMotion()
  const { text, tone } = openStatusLabel(status)
  const variant = tone === 'unknown' ? 'closed' : tone
  const color = colors[TEXT[variant]]
  const pulse = useSharedValue(0)
  const pulsing = variant === 'open' && !reduced
  useEffect(() => {
    if (pulsing) pulse.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.linear }), -1, false)
  }, [pulse, pulsing])
  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 1.4 * pulse.value }],
    opacity: 0.45 * (1 - pulse.value),
  }))
  return (
    <View accessibilityLabel={text} testID={`open-status-${variant}`} style={styles.pill}>
      <View style={styles.dotBox}>
        {pulsing ? <Animated.View style={[styles.dot, { backgroundColor: color }, halo]} /> : null}
        <View
          style={[
            styles.dot,
            variant === 'closed'
              ? { borderWidth: 2, borderColor: color }
              : { backgroundColor: color },
          ]}
        />
      </View>
      <Text variant="label" color={TEXT[variant]} numberOfLines={1} dense style={styles.text}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.sm },
  dotBox: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  text: { flexShrink: 1 },
})
