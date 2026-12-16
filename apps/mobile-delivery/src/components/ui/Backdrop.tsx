import { StyleSheet, View, type ViewStyle } from 'react-native'
import { useTheme } from '@/theme'

const LAYERS = 16

/** A soft round glow: stacked circles, each faint, so the edge fades out. */
export function Glow({ color, size, strength = 1, style }: { color: string; size: number; strength?: number; style?: ViewStyle }) {
  return (
    <View
      pointerEvents="none"
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      {Array.from({ length: LAYERS }, (_, i) => {
        const d = size * (1 - i / LAYERS)
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: d,
              height: d,
              borderRadius: d / 2,
              backgroundColor: color,
              opacity: 0.024 * strength,
            }}
          />
        )
      })}
    </View>
  )
}

const GRID_V = 7
const GRID_H = 14

/**
 * The night stage behind every screen: the logo's two colours as soft glows
 * and a faint street grid. Quiet on Day.
 */
export function Backdrop() {
  const { colors, scheme } = useTheme()
  const night = scheme === 'dark'
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <View style={[StyleSheet.absoluteFill, { opacity: night ? 0.5 : 0.35, flexDirection: 'row', justifyContent: 'space-between' }]}>
        {Array.from({ length: GRID_V }, (_, i) => (
          <View key={i} style={{ width: 1, backgroundColor: colors.hairline }} />
        ))}
      </View>
      <View style={[StyleSheet.absoluteFill, { opacity: night ? 0.5 : 0.35, justifyContent: 'space-between' }]}>
        {Array.from({ length: GRID_H }, (_, i) => (
          <View key={i} style={{ height: 1, backgroundColor: colors.hairline }} />
        ))}
      </View>
      <Glow color={colors.routeStart} size={460} strength={night ? 1.3 : 0.6} style={{ position: 'absolute', top: -190, end: -170 }} />
      <Glow color={colors.routeEnd} size={420} strength={night ? 1 : 0.5} style={{ position: 'absolute', bottom: -190, start: -190 }} />
    </View>
  )
}
