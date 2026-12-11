import { useEffect } from 'react'
import { Platform, RefreshControl, StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { space, useMotion, useTheme } from '@/theme'
import { Arc } from './Arc'

export interface ArcRefreshProps {
  refreshing: boolean
  onRefresh: () => void
}

/**
 * Brand pull-to-refresh, built on the native `RefreshControl` so the gesture
 * stays reliable on both platforms (a fully custom pull was judged too risky
 * on Android). Brand-tinted on Android (brandText spinner on a surface disc);
 * on iOS the native spinner is hidden and `ArcRefreshIndicator` draws the Arc.
 *
 * Usage (the indicator is a sibling overlay of the list, inside one container):
 *
 *   <View style={{ flex: 1 }}>
 *     <FlatList
 *       refreshControl={<ArcRefresh refreshing={refreshing} onRefresh={refetch} />}
 *       ...
 *     />
 *     <ArcRefreshIndicator refreshing={refreshing} />
 *   </View>
 *
 * The indicator renders nothing on Android, so it is safe to always include.
 */
export function ArcRefresh({ refreshing, onRefresh }: ArcRefreshProps) {
  const { colors } = useTheme()
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor="transparent"
      colors={[colors.brandText]}
      progressBackgroundColor={colors.surface}
    />
  )
}

export interface ArcRefreshIndicatorProps {
  refreshing: boolean
  /** Distance from the top of the container. Default `space.lg`. */
  offset?: number
}

/** iOS: an Arc that fades in and rotates while refreshing; static under Reduce Motion. Android: nothing. */
export function ArcRefreshIndicator({
  refreshing,
  offset = space.lg,
}: ArcRefreshIndicatorProps) {
  const { reduced, timing } = useMotion()
  const rotation = useSharedValue(0)
  const opacity = useSharedValue(0)

  useEffect(() => {
    opacity.value = withTiming(refreshing ? 1 : 0, timing('base'))
    if (refreshing && !reduced) {
      rotation.value = 0
      rotation.value = withRepeat(
        withTiming(360, { duration: 900, easing: Easing.linear }),
        -1,
        false,
      )
    } else {
      rotation.value = 0
    }
  }, [refreshing, reduced])

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }))

  if (Platform.OS !== 'ios') return null
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, { top: offset }, fade]}
    >
      <Animated.View style={spin}>
        <Arc size={28} thickness={2.5} quarters={3} rotate={0} />
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', start: 0, end: 0, alignItems: 'center' },
})
