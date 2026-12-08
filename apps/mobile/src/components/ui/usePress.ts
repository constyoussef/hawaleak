import { useState } from 'react'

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
