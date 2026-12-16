import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { space, useThemedStyles, type Theme } from '@/theme'
import { useAiMotion, useTick } from './motion'

const SIZE = 132
const RINGS = [0, 1, 2]
const CYCLE_MS = 2400

/** One ring growing from the centre while it fades. Reduce Motion: three still rings. */
function Ring({ index }: { index: number }) {
  const { reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const progress = useSharedValue(reduced ? (index + 1) / (RINGS.length + 1) : 0)
  useEffect(() => {
    if (reduced) return
    progress.value = withDelay(
      (index * CYCLE_MS) / RINGS.length,
      withRepeat(withTiming(1, { duration: CYCLE_MS, easing: Easing.linear }), -1, false),
    )
  }, [index, progress, reduced])
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: 0.25 + 0.75 * progress.value }],
    opacity: reduced ? 0.25 : 0.55 * (1 - progress.value),
  }))
  return <Animated.View style={[styles.ring, animated]} />
}

export interface AiRadarProps {
  radiusKm: number | null
}

/** The search radar: rings spreading from "you", and the radius that counts up when the agent widens the search. */
export function AiRadar({ radiusKm }: AiRadarProps) {
  const { fadeIn, fadeOut, reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const shown = useTick(radiusKm ?? undefined, reduced)
  if (radiusKm === null) return null
  return (
    <Animated.View
      testID="ai-radar"
      entering={fadeIn}
      exiting={fadeOut}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.box}
    >
      <View style={styles.field}>
        {RINGS.map((i) => (
          <Ring key={i} index={i} />
        ))}
        <View style={styles.dot} />
      </View>
      <Text variant="label" color="ink2">
        {ai.radar.radius({ radiusKm: shown ?? radiusKm })}
      </Text>
    </Animated.View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { alignItems: 'center', gap: space.sm },
    field: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
    ring: {
      position: 'absolute',
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      borderWidth: 2,
      borderColor: t.colors.brand,
    },
    dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: t.colors.warm },
  })
