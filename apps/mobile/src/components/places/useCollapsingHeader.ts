import { useEffect, useState } from 'react'
import {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMotion } from '@/theme'

/** Height of the collapsed top bar below the status bar. */
export const BAR_HEIGHT = 56
/** Scroll distance over which the top bar fades in. */
const FADE_DISTANCE = 48
/** Resting offset of the content before it eases in. */
const ENTER_OFFSET = 12

/**
 * What every place page does on scroll: a top bar that fades in once the
 * page has scrolled `end` points (measured to the bar's bottom edge by the
 * page), and content that rises into place on mount (translateY only, never
 * opacity: the body must stay visible if the animation never runs). Reduce
 * Motion: the bar switches without fading and nothing rises.
 *
 * `end` is where the bar is fully shown, as a function of the bar's height.
 */
export function useCollapsingHeader(end: (barTop: number) => number) {
  const insets = useSafeAreaInsets()
  const { reduced, timing } = useMotion()
  const barTop = insets.top + BAR_HEIGHT
  const barEnd = useSharedValue(end(barTop))
  const scrollY = useSharedValue(0)
  const endValue = end(barTop)
  useEffect(() => {
    barEnd.value = endValue
  }, [endValue, barEnd])
  const [barOn, setBarOn] = useState(false)
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y
    runOnJS(setBarOn)(e.contentOffset.y >= barEnd.value)
  })
  const barStyle = useAnimatedStyle(() => {
    if (reduced) return { opacity: scrollY.value >= barEnd.value ? 1 : 0 }
    return {
      opacity: interpolate(
        scrollY.value,
        [barEnd.value - FADE_DISTANCE, barEnd.value],
        [0, 1],
        Extrapolation.CLAMP,
      ),
    }
  })
  const enter = useSharedValue(reduced ? 1 : 0)
  useEffect(() => {
    if (!reduced) enter.value = withTiming(1, timing('gentle', 'enter'))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, [])
  const enterStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - enter.value) * ENTER_OFFSET }],
  }))
  return { scrollY, onScroll, barOn, barStyle, barTop, enterStyle, topInset: insets.top }
}
