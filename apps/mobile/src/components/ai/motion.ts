import { useMemo } from 'react'
import {
  FadeIn,
  LinearTransition,
  withDelay,
  withSpring,
  withTiming,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated'
import { springs, useMotion } from '@/theme'

const STAGGER_MS = 55

/** Rises 10 px into place while scaling 0.98 to 1; opacity follows on a short timing. All on the UI thread. */
const riseAnimation =
  (index: number): EntryExitAnimationFunction =>
  () => {
    'worklet'
    const delay = index * STAGGER_MS
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.98 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: 220 })),
        transform: [
          { translateY: withDelay(delay, withSpring(0, springs.move)) },
          { scale: withDelay(delay, withSpring(1, springs.move)) },
        ],
      },
    }
  }

/** A small badge popping in. */
const popAnimation =
  (delayMs: number): EntryExitAnimationFunction =>
  () => {
    'worklet'
    return {
      initialValues: { opacity: 0, transform: [{ scale: 0.7 }] },
      animations: {
        opacity: withDelay(delayMs, withTiming(1, { duration: 160 })),
        transform: [{ scale: withDelay(delayMs, withSpring(1, springs.press)) }],
      },
    }
  }

/** Leaves fast: fades while shrinking to 0.96. */
const leaveAnimation: EntryExitAnimationFunction = () => {
  'worklet'
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withTiming(0, { duration: 170 }),
      transform: [{ scale: withTiming(0.96, { duration: 170 }) }],
    },
  }
}

const LAYOUT = LinearTransition.springify()
  .duration(springs.move.duration)
  .dampingRatio(springs.move.dampingRatio)

/**
 * Entering, exiting and layout animations of the AI workspace (iOS-like
 * springs from the theme). Every one is `undefined` under Reduce Motion, so the
 * screen renders its final state at once. The set is stable between renders.
 */
export function useAiMotion() {
  const { reduced } = useMotion()
  return useMemo(
    () => ({
      reduced,
      fadeIn: reduced ? undefined : FadeIn.duration(150),
      /** Exit: fade and shrink, 170 ms. */
      fadeOut: reduced ? undefined : leaveAnimation,
      /** A card, row or chip rising into place, `index` steps (55 ms each) after the first. */
      rise: (index = 0) => (reduced ? undefined : riseAnimation(index)),
      pop: (delayMs = 0) => (reduced ? undefined : popAnimation(delayMs)),
      /** Siblings glide to their new place when a row is inserted, folded or removed. */
      layout: reduced ? undefined : LAYOUT,
    }),
    [reduced],
  )
}
