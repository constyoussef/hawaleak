import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { Text } from '@/components/ui'
import { aiKey } from '@/i18n/ai'
import { radius, space, useMotion, useThemedStyles, type Theme } from '@/theme'

const DOTS = [0, 1, 2]

function Dot({ index, still }: { index: number; still: boolean }) {
  const styles = useThemedStyles(makeStyles)
  const level = useSharedValue(still ? 0.6 : 0.25)
  useEffect(() => {
    if (still) {
      level.value = 0.6
      return
    }
    level.value = withDelay(
      index * 160,
      withRepeat(withSequence(withTiming(1, { duration: 420 }), withTiming(0.25, { duration: 420 })), -1),
    )
  }, [index, level, still])
  const animated = useAnimatedStyle(() => ({ opacity: level.value }))
  return <Animated.View style={[styles.dot, animated]} />
}

/** The single status line of a run (`agent.thinking`): the key's words and a soft three-dot pulse (still under Reduce Motion). */
export function AiStatusLine({ statusKey }: { statusKey: string }) {
  const styles = useThemedStyles(makeStyles)
  const { reduced } = useMotion()
  return (
    <View accessibilityLiveRegion="polite" style={styles.row}>
      <View style={styles.dots}>
        {DOTS.map((i) => (
          <Dot key={i} index={i} still={reduced} />
        ))}
      </View>
      <Text variant="bodySmall" color="ink2">
        {aiKey(statusKey)}
      </Text>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
    dots: { flexDirection: 'row', gap: space.xs },
    dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: t.colors.brandText },
  })
