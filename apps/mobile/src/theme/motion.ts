import { Easing, useReducedMotion } from 'react-native-reanimated'
import { motion } from './tokens'

/** Duration names from the motion tokens (instant is 0). */
export type DurationKind = keyof typeof motion.duration
export type EasingKind = keyof typeof motion.easing

/** A Reanimated `withTiming` config built from the tokens. */
export function timing(
  kind: DurationKind = 'base',
  easing: EasingKind = 'standard',
) {
  const [x1, y1, x2, y2] = motion.easing[easing]
  return {
    duration: motion.duration[kind],
    easing: Easing.bezier(x1, y1, x2, y2),
  }
}

/** The save-pop spring config (`withSpring`). */
export const saveSpring = {
  damping: motion.spring.save.damping,
  stiffness: motion.spring.save.stiffness,
}

/**
 * iOS-like springs (Reanimated 4 `duration` + `dampingRatio` form): `move` settles
 * calmly with a hint of overshoot (layout, entrances, panels); `press` is the
 * snappy one for touch feedback. Callers skip them under Reduce Motion.
 */
export const springs = {
  move: { duration: 500, dampingRatio: 0.86 },
  press: { duration: 260, dampingRatio: 0.9 },
} as const

/**
 * Motion config that respects Reduce Motion: `timing()` is instant (0 ms)
 * and `spring` is null, so callers set the value directly instead of
 * animating. `reduced` lets a component skip decorative motion entirely.
 */
export function useMotion() {
  const reduced = useReducedMotion()
  return {
    reduced,
    timing: (kind: DurationKind = 'base', easing: EasingKind = 'standard') =>
      reduced ? timing('instant', easing) : timing(kind, easing),
    spring: reduced ? null : saveSpring,
  }
}
