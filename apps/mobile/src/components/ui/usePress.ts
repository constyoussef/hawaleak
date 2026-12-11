import { useState } from 'react'
import { Pressable } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useMotion } from '@/theme/motion'

/** Press feedback (motion spec, section 6): scale 0.98 plus a surface2 fill where the component has one. */
export const PRESS_SCALE = 0.98
export const pressedScale = { transform: [{ scale: PRESS_SCALE }] } as const

/** Press state from onPressIn/Out: a Pressable style function is avoided in favour of static styles. */
export function usePress() {
  const [pressed, setPressed] = useState(false)
  return {
    pressed,
    handlers: {
      onPressIn: () => setPressed(true),
      onPressOut: () => setPressed(false),
    },
  }
}

/** A Pressable whose `style` may include a Reanimated animated style. */
export const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

/**
 * Animated press: `pressed` state plus an `animatedStyle` that eases the scale
 * to 0.98 over the `fast` duration and back (instant under Reduce Motion).
 * Spread `handlers` on an `AnimatedPressable` and add `animatedStyle` to its style.
 */
export function useAnimatedPress() {
  const { pressed, handlers } = usePress()
  const { timing } = useMotion()
  const scale = useSharedValue(1)
  const to = (value: number) => {
    scale.value = withTiming(value, timing('fast'))
  }
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  return {
    pressed,
    animatedStyle,
    handlers: {
      onPressIn: () => {
        handlers.onPressIn()
        to(PRESS_SCALE)
      },
      onPressOut: () => {
        handlers.onPressOut()
        to(1)
      },
    },
  }
}
