import { Animated, StyleSheet, View } from 'react-native'
import { FONT, radius, space, typeScale, useTheme } from '@/theme'
import { AppText } from '@/components/ui'
import { useLight } from './useLight'

const STRIPES = 9

/** A row of awning stripes with a scalloped edge. */
function Stripes({ a, b }: { a: string; b: string }) {
  return (
    <View style={{ flexDirection: 'row', height: 44 }}>
      {Array.from({ length: STRIPES }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            backgroundColor: i % 2 === 0 ? a : b,
            borderBottomLeftRadius: 14,
            borderBottomRightRadius: 14,
          }}
        />
      ))}
    </View>
  )
}

/**
 * The shop front: an awning and a sign. Open lights the sign and colours the
 * awning; closed dims both (450 ms, instant with Reduce Motion). The words on
 * the screen say the same thing, so light is never the only signal.
 */
export function ShopSign({ name, subtitle, lit }: { name: string; subtitle?: string; lit: boolean }) {
  const { colors } = useTheme()
  const light = useLight(lit)
  const nameStyle = {
    ...typeScale.largeHeading,
    fontFamily: FONT.displayExtraBold,
    textAlign: 'center' as const,
  }
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View>
        <Stripes a={colors.awningDimA} b={colors.awningDimB} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
          <Stripes a={colors.awningA} b={colors.awningB} />
        </Animated.View>
      </View>
      <View
        style={{
          marginTop: -space.sm,
          marginHorizontal: space.xl,
          backgroundColor: colors.sign,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.separator,
          paddingVertical: space.lg,
          paddingHorizontal: space.lg,
          gap: space.xs,
          alignItems: 'center',
        }}
      >
        <View style={{ alignSelf: 'stretch' }}>
          <Text2 style={{ ...nameStyle, color: colors.signDim }} text={name} />
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
            <Text2
              style={{
                ...nameStyle,
                color: colors.signLit,
                textShadowColor: colors.live,
                textShadowRadius: 14,
                textShadowOffset: { width: 0, height: 0 },
              }}
              text={name}
            />
          </Animated.View>
        </View>
        {subtitle ? (
          <AppText variant="caption" center style={{ color: colors.signDim }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}

function Text2({ text, style }: { text: string; style: object }) {
  return (
    <Animated.Text numberOfLines={2} style={style}>
      {text}
    </Animated.Text>
  )
}
