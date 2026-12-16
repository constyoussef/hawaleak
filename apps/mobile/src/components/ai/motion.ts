import { useEffect, useRef, useState } from 'react'
import { FadeIn, FadeInDown, FadeOut, LinearTransition, ZoomIn } from 'react-native-reanimated'
import { useMotion } from '@/theme'

/**
 * Entering, exiting and layout animations of the AI workspace. Every one is
 * `undefined` under Reduce Motion, so the screen renders its final state at once.
 */
export function useAiMotion() {
  const { reduced } = useMotion()
  return {
    reduced,
    fadeIn: reduced ? undefined : FadeIn.duration(180),
    fadeOut: reduced ? undefined : FadeOut.duration(220),
    /** A card or chip rising into place, `index` steps (about 70 ms each) after the first. */
    rise: (index = 0) =>
      reduced ? undefined : FadeInDown.delay(index * 70).springify().damping(18),
    /** A small badge popping in after its card. */
    pop: (delayMs = 0) => (reduced ? undefined : ZoomIn.delay(delayMs).springify().damping(14)),
    layout: reduced ? undefined : LinearTransition.duration(240),
  }
}

/**
 * A number that counts up to `target` (ease-out, about 700 ms). Reduce Motion,
 * or no target, shows the target at once.
 */
export function useTick(target: number | undefined, reduced: boolean): number | undefined {
  const [shown, setShown] = useState<number | undefined>(reduced ? target : target === undefined ? undefined : 0)
  const latest = useRef(shown ?? 0)
  useEffect(() => {
    if (target === undefined || reduced) {
      latest.current = target ?? 0
      setShown(target)
      return
    }
    const from = latest.current
    const steps = 16
    let i = 0
    const timer = setInterval(() => {
      i += 1
      const t = 1 - (1 - i / steps) ** 3
      latest.current = Math.round(from + (target - from) * t)
      setShown(latest.current)
      if (i >= steps) clearInterval(timer)
    }, 45)
    return () => clearInterval(timer)
  }, [target, reduced])
  return shown
}
