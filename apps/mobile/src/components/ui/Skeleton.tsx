import { useEffect } from 'react'
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

export interface SkeletonProps {
  width?: DimensionValue
  height?: number
  radius?: number
  /** Lighter bar for use on a surface3 background. */
  tone?: 'surface3' | 'surface2'
  style?: StyleProp<ViewStyle>
}

/** Placeholder bar; pulses unless Reduce Motion is on. */
export function Skeleton({
  width = '100%',
  height = 14,
  radius: r = radius.xs,
  tone = 'surface3',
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

/** A list row placeholder: thumbnail block + two text bars. */
export function SkeletonRow({ avatar = true }: { avatar?: boolean }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.row} accessibilityLabel="جاري التحميل">
      {avatar ? <Skeleton width={48} height={48} radius={radius.md} /> : null}
      <View style={styles.lines}>
        <Skeleton width="60%" height={14} />
        <Skeleton width="35%" height={12} tone="surface2" />
      </View>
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
