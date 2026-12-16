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
import { LOGO_GRADIENT, space, useThemedStyles, type Theme } from '@/theme'
import { Counter } from './Counter'
import { useAiMotion } from './motion'

const SIZE = 132
const CYCLE_MS = 2600
/** Pink, coral, orange: the first three stops of the logo gradient, one per ring. */
const RING_COLORS = [LOGO_GRADIENT[0], LOGO_GRADIENT[1], LOGO_GRADIENT[2]] as const

/** One ring growing from the centre (ease-out) while it fades; its opacity follows its scale. Reduce Motion: still rings. */
function Ring({ index }: { index: number }) {
  const { reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const progress = useSharedValue(reduced ? (index + 1) / (RING_COLORS.length + 1) : 0)
  useEffect(() => {
    if (reduced) return
    progress.value = withDelay(
      (index * CYCLE_MS) / RING_COLORS.length,
      withRepeat(withTiming(1, { duration: CYCLE_MS, easing: Easing.out(Easing.cubic) }), -1, false),
    )
  }, [index, progress, reduced])
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: 0.2 + 0.8 * progress.value }],
    opacity: reduced ? 0.3 : 0.6 * (1 - progress.value),
  }))
  return <Animated.View style={[styles.ring, { borderColor: RING_COLORS[index] }, animated]} />
}

export interface AiRadarProps {
  radiusKm: number | null
}

/** The search radar: gradient rings spreading from "you", and the radius that counts up when the agent widens the search. */
export function AiRadar({ radiusKm }: AiRadarProps) {
  const { fadeIn, fadeOut, layout } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  if (radiusKm === null) return null
  return (
    <Animated.View
      testID="ai-radar"
      entering={fadeIn}
      exiting={fadeOut}
      layout={layout}
      accessibilityLabel={ai.radar.radius({ radiusKm })}
      style={styles.box}
    >
      <View style={styles.field}>
        {RING_COLORS.map((_, i) => (
          <Ring key={i} index={i} />
        ))}
        <View style={styles.dot} />
      </View>
      <View style={styles.label}>
        <Text variant="label" color="ink2">
          {ai.radar.searchRadius}
        </Text>
        <Counter value={radiusKm} variant="label" color="ink2" />
        <Text variant="label" color="ink2">
          {ai.radar.unit}
        </Text>
      </View>
    </Animated.View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { alignItems: 'center', gap: space.sm },
    field: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
    label: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    ring: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2 },
    dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: t.colors.warm },
  })
