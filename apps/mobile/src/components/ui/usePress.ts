import { useState } from 'react'

/** Press state from onPressIn/Out: NativeWind's css-interop drops Pressable's style function. */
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
