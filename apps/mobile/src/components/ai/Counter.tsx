import { useEffect } from 'react'
import { StyleSheet, TextInput } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { TextColor } from '@/components/ui'
import { typeScale, useTheme, type TypeVariant } from '@/theme'
import { useAiMotion } from './motion'

const AnimatedInput = Animated.createAnimatedComponent(TextInput)

export interface CounterProps {
  value: number
  variant?: TypeVariant
  color?: TextColor
}

/**
 * A number that counts up to `value` on the UI thread: a shared value drives
 * the text of a read-only input, so nothing re-renders while it ticks. Reduce
 * Motion shows the value at once.
 */
export function Counter({ value, variant = 'bodySmall', color = 'ink' }: CounterProps) {
  const { colors } = useTheme()
  const { reduced } = useAiMotion()
  const shown = useSharedValue(reduced ? value : 0)
  useEffect(() => {
    shown.value = reduced
      ? value
      : withTiming(value, { duration: 700, easing: Easing.out(Easing.cubic) })
  }, [reduced, shown, value])
  const animatedProps = useAnimatedProps(() => ({ text: String(Math.round(shown.value)) }) as never)
  return (
    <AnimatedInput
      editable={false}
      pointerEvents="none"
      importantForAccessibility="no"
      defaultValue={String(value)}
      animatedProps={animatedProps}
      style={[typeScale[variant], styles.input, { color: colors[color] }]}
    />
  )
}

const styles = StyleSheet.create({ input: { padding: 0, margin: 0 } })
