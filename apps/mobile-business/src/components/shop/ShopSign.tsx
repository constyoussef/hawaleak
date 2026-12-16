import { Animated, StyleSheet, View } from 'react-native'
import { radius, space, typeScale, useTheme } from '@/theme'
import { AppText } from '@/components/ui'
import { useLight } from './useLight'

const STRIPES = 9

/** A row of awning stripes: a top sheen, a shade band under the edge and a scalloped hem. */
function Stripes({ a, b, shade, highlight }: { a: string; b: string; shade: string; highlight: string }) {
  return (
    <View style={{ flexDirection: 'row', height: 56 }}>
      {Array.from({ length: STRIPES }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            backgroundColor: i % 2 === 0 ? a : b,
            borderBottomLeftRadius: 18,
            borderBottomRightRadius: 18,
            overflow: 'hidden',
          }}
        >
          <View style={{ height: 8, backgroundColor: highlight }} />
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 16, backgroundColor: shade }} />
        </View>
      ))}
    </View>
  )
}

/**
 * The shop front: an awning and a neon sign. Open lights the sign (cyan glow)
 * and colours the awning; closed dims both (450 ms, instant with Reduce
 * Motion). The words next to it say the same, so light is never the only signal.
 */
export function ShopSign({ name, subtitle, lit }: { name: string; subtitle?: string; lit: boolean }) {
  const { colors } = useTheme()
  const light = useLight(lit)
  const nameStyle = { ...typeScale.sign, textAlign: 'center' as const }
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={{
          shadowColor: colors.sign,
          shadowOpacity: 0.55,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 10 },
          elevation: 6,
        }}
      >
        <Stripes a={colors.awningDimA} b={colors.awningDimB} shade={colors.shade} highlight={colors.highlight} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
          <Stripes a={colors.awningA} b={colors.awningB} shade={colors.shade} highlight={colors.highlight} />
        </Animated.View>
      </View>
      <View
        style={{
          marginTop: space.xl,
          marginHorizontal: space.xl,
          backgroundColor: colors.sign,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.panelBorder,
          paddingVertical: space.xl,
          paddingHorizontal: space.xl,
          gap: space.xs,
          alignItems: 'center',
        }}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: light,
              borderRadius: radius.lg,
              borderWidth: 2,
              borderColor: colors.live,
              shadowColor: colors.live,
              shadowOpacity: 0.95,
              shadowRadius: 22,
              shadowOffset: { width: 0, height: 0 },
            },
          ]}
        />
        <View style={{ alignSelf: 'stretch' }}>
          <Animated.Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.45}
            style={{ ...nameStyle, color: colors.signDim }}
          >
            {name}
          </Animated.Text>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
            <Animated.Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.45}
              style={{
                ...nameStyle,
                color: colors.signLit,
                textShadowColor: colors.live,
                textShadowRadius: 18,
                textShadowOffset: { width: 0, height: 0 },
              }}
            >
              {name}
            </Animated.Text>
          </Animated.View>
        </View>
        {subtitle ? (
          <AppText variant="label" center numberOfLines={1} style={{ color: colors.signDim }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}
