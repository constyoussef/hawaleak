import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme, type Palette } from '@/theme'

/** Palette keys whose value is a plain colour string. */
export type PaletteColor = {
  [K in keyof Palette]: Palette[K] extends string ? K : never
}[keyof Palette]

export interface ArcProps {
  /** Outer diameter. */
  size: number
  /** Stroke width. Default 3 (2.5 reads better under 28). */
  thickness?: number
  /** A palette colour. Ignored when `tint` is set. Default `brand`. */
  color?: PaletteColor
  /** A computed colour, e.g. a category's `fg` from `useCategoryAccent`. */
  tint?: string
  /** How much of the ring is drawn: 1 = 90°, 2 = 180°, 3 = 270°. Default 2. */
  quarters?: 1 | 2 | 3
  /** Rotation in degrees (the opening points down-start at 0). Default -35. */
  rotate?: number
  /** Draws the peach "you" dot in the centre, at this diameter. */
  dot?: number
  opacity?: number
  style?: StyleProp<ViewStyle>
}

/**
 * The Mada arc motif ("within reach"): a ring segment drawn with View borders,
 * so it needs no SVG dependency. Decorative: hidden from accessibility.
 */
export function Arc({
  size,
  thickness = 3,
  color = 'brand',
  tint,
  quarters = 2,
  rotate = -35,
  dot,
  opacity = 1,
  style,
}: ArcProps) {
  const { colors } = useTheme()
  const stroke = tint ?? colors[color]
  const clear = 'transparent'
  const ring: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: thickness,
    borderTopColor: stroke,
    borderEndColor: stroke,
    borderBottomColor: quarters === 3 ? stroke : clear,
    borderStartColor: clear,
    transform: [{ rotate: `${rotate}deg` }],
    opacity,
  }
  if (quarters === 1) ring.borderEndColor = clear
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size }, style]}
    >
      <View style={[StyleSheet.absoluteFill, ring]} />
      {dot ? (
        <View
          style={[
            styles.dot,
            {
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              top: (size - dot) / 2,
              start: (size - dot) / 2,
              backgroundColor: colors.warm,
            },
          ]}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  dot: { position: 'absolute' },
})
