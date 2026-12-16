import { useEffect } from 'react'
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useUiStrings } from '@/i18n/ui'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

export interface SkeletonProps {
  width?: DimensionValue
  height?: number
  radius?: number
  /** surface2 by default; surface3 for use on a surface2 background. */
  tone?: 'surface3' | 'surface2'
  style?: StyleProp<ViewStyle>
}

/** Placeholder bar; pulses unless Reduce Motion is on. */
export function Skeleton({
  width = '100%',
  height = 14,
  radius: r = radius.xs,
  tone = 'surface2',
  style,
}: SkeletonProps) {
  const styles = useThemedStyles(makeStyles)
  const reduceMotion = useReducedMotion()
  const opacity = useSharedValue(1)
  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1
      return
    }
    opacity.value = withRepeat(withTiming(0.55, { duration: 800 }), -1, true)
  }, [opacity, reduceMotion])
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: r }, styles[tone], animated, style]}
    />
  )
}

/**
 * A place-row placeholder, shaped like the real row: a 40 disc, two lines
 * (62% / 38%), a short numeral block and a 44 circle (the call button).
 */
export function SkeletonRow({ avatar = true }: { avatar?: boolean }) {
  const styles = useThemedStyles(makeStyles)
  const ui = useUiStrings()
  return (
    <View style={styles.row} accessibilityLabel={ui.loading}>
      {avatar ? <Skeleton width={40} height={40} radius={radius.pill} /> : null}
      <View style={styles.lines}>
        <Skeleton width="62%" height={14} />
        <Skeleton width="38%" height={12} />
      </View>
      <Skeleton width={36} height={16} />
      <Skeleton width={44} height={44} radius={radius.pill} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    surface3: { backgroundColor: t.colors.surface3 },
    surface2: { backgroundColor: t.colors.surface2 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    lines: { flex: 1, gap: space.sm },
  })
