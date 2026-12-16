import { Animated, StyleSheet, View } from 'react-native'
import { space, useTheme } from '@/theme'
import { Scrim } from './Scrim'
import { useLight } from './useLight'

/**
 * The night stage behind the sign: stacked soft circles of the logo blue and
 * cyan that read as a glow. The cyan part is "live": it fades out when closed.
 */
export function Stage({ lit, children }: { lit: boolean; children: React.ReactNode }) {
  const { colors } = useTheme()
  const light = useLight(lit)
  const circle = (size: number, color: string, top: number) => (
    <View
      style={{
        position: 'absolute',
        top,
        alignSelf: 'center',
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
      }}
    />
  )
  return (
    <View style={{ overflow: 'hidden', paddingBottom: space.xl }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {circle(620, colors.glowBlue, -300)}
        {circle(440, colors.glowBlue, -190)}
        <Animated.View style={{ opacity: light }}>
          {circle(360, colors.glowLive, -30)}
          {circle(240, colors.glowLive, 30)}
        </Animated.View>
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
          <Scrim color={colors.canvas} height={56} />
        </View>
      </View>
      {children}
    </View>
  )
}
