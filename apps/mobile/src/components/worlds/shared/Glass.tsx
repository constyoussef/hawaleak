import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import { GLASS, radius as radii, useTheme } from '@/theme'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { linear } from '@/theme/gradients'

export interface GlassProps extends ViewProps {
  /** A little brighter fill (buttons, tiles). */
  strong?: boolean
  /** Orange edge: the active / selected state. */
  active?: boolean
  /** Nearly opaque fill: panels and bars that sit over photos and must keep text readable. */
  bar?: boolean
  /** The scheme-following panel for light worlds: `surface` fill and a `separator` edge, no sheen. */
  solid?: boolean
  radius?: number
  /** Makes the panel a button with the press feedback of the other controls. */
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * The worlds' panel primitive. Glass (Ember's): a translucent fill, a 1px light edge and a faint
 * top-to-bottom sheen, all on one view (no blur: that needs a native module).
 * No Android `elevation` on purpose: on a translucent view it draws a grey box.
 */
export function Glass({
  strong = false,
  active = false,
  bar = false,
  solid = false,
  radius = radii.xl,
  onPress,
  style,
  children,
  ...rest
}: GlassProps) {
  const { handlers, animatedStyle } = useAnimatedPress()
  const { colors } = useTheme()
  const look = [
    styles.base,
    solid ? { backgroundColor: colors.surface, borderColor: colors.separator } : styles.sheen,
    { borderRadius: radius },
    strong && !solid && styles.strong,
    bar && !solid && styles.bar,
    active && (solid ? { borderColor: colors.brandText } : styles.active),
    style,
  ]
  if (!onPress) {
    return (
      <View {...rest} style={look}>
        {children}
      </View>
    )
  }
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      onPress={onPress}
      {...handlers}
      style={[look, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderColor: GLASS.border,
    overflow: 'hidden',
  },
  sheen: {
    backgroundColor: GLASS.fill,
    experimental_backgroundImage: linear('to bottom', [
      [GLASS.sheen[0], '0%'],
      [GLASS.sheen[1], '60%'],
    ]),
  },
  strong: { backgroundColor: GLASS.fillStrong },
  bar: { backgroundColor: GLASS.bar },
  active: { borderColor: GLASS.borderActive },
})
