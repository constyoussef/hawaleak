import { useState } from 'react'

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
