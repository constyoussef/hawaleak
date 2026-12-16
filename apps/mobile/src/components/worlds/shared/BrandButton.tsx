import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import {
  GLASS,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { linear } from '@/theme/gradients'

export interface BrandButtonProps {
  label: string
  onPress: () => void
  icon?: keyof typeof Ionicons.glyphMap
  /** md is 48 high, lg is 56. */
  size?: 'md' | 'lg'
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
}

/** The single primary action of an Ember screen: an amber gradient pill with dark text. */
export function BrandButton({
  label,
  onPress,
  icon,
  size = 'lg',
  accessibilityLabel,
  style,
}: BrandButtonProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      {...handlers}
      style={[
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        animatedStyle,
        style,
      ]}
    >
      <View style={styles.content}>
        {icon ? (
          <Ionicons name={icon} size={20} color={colors.onBrand} />
        ) : null}
        <Text variant="label" color="onBrand" dense numberOfLines={1}>
          {label}
        </Text>
      </View>
    </AnimatedPressable>
  )
}

export interface BrandIconButtonProps {
  icon: keyof typeof Ionicons.glyphMap
  onPress: () => void
  accessibilityLabel: string
  style?: StyleProp<ViewStyle>
}

/** A 44 round amber button with one glyph (the call button on a card). */
export function BrandIconButton({
  icon,
  onPress,
  accessibilityLabel,
  style,
}: BrandIconButtonProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      {...handlers}
      style={[styles.base, styles.round, animatedStyle, style]}
    >
      <Ionicons name={icon} size={20} color={colors.onBrand} />
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    base: {
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      paddingHorizontal: space.xl,
      // Opaque fallback under the gradient (and the shape the iOS glow follows).
      backgroundColor: t.colors.brand,
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.tileTop, '0%'],
        [GLASS.tileBottom, '100%'],
      ]),
      ...Platform.select({
        ios: {
          shadowColor: t.colors.brand,
          shadowOpacity: 0.35,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
        },
        default: {},
      }),
    },
    md: { minHeight: 48 },
    lg: { minHeight: 56 },
    round: { width: 44, height: 44, paddingHorizontal: 0 },
    content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  })
