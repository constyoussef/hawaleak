import type { ReactNode } from 'react'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'
import { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { AnimatedPressable } from '@/components/ui/usePress'
import { springs } from '@/theme'
import { useAiMotion } from './motion'

export interface PressScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Scale while pressed. */
  to?: number
}

/** iOS press feedback: shrinks to 0.97 on touch-down with the snappy spring and springs back on release. */
export function PressScale({ children, style, to = 0.97, onPressIn, onPressOut, ...rest }: PressScaleProps) {
  const { reduced } = useAiMotion()
  const scale = useSharedValue(1)
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (!reduced) scale.value = withSpring(to, springs.press)
        onPressIn?.(e)
      }}
      onPressOut={(e) => {
        if (!reduced) scale.value = withSpring(1, springs.press)
        onPressOut?.(e)
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  )
}
