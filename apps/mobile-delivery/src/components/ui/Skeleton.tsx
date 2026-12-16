import { useEffect, useRef } from 'react'
import { Animated, type DimensionValue } from 'react-native'
import { radius, useReduceMotion, useTheme } from '@/theme'

/** A grey placeholder bar; shimmers (1.6 s loop) unless Reduce Motion is on. */
export function Skeleton({ height = 20, width = '100%' }: { height?: number; width?: DimensionValue }) {
  const { colors } = useTheme()
  const reduce = useReduceMotion()
  const pulse = useRef(new Animated.Value(0.55)).current
  useEffect(() => {
    if (reduce) {
      pulse.setValue(0.8)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 800, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse, reduce])
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height, width, borderRadius: radius.sm, backgroundColor: colors.surface3, opacity: pulse }}
    />
  )
}
