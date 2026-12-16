import {
  ActivityIndicator,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Text, type TextColor } from './Text'
import { AnimatedPressable, useAnimatedPress } from './usePress'

export type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'destructive'

export interface ButtonProps {
  label: string
  onPress?: () => void
  variant?: ButtonVariant
  /** md is 48 high, lg is 56. */
  size?: 'md' | 'lg'
  loading?: boolean
  disabled?: boolean
  /** Optional leading icon. */
  icon?: keyof typeof Ionicons.glyphMap
  fullWidth?: boolean
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
}

const LABEL_COLOR: Record<ButtonVariant, TextColor> = {
  primary: 'onBrand',
  secondary: 'ink',
  plain: 'brandText',
  destructive: 'danger',
}

/** Crimson fill is for the one primary action on a screen; everything else is secondary, plain or destructive. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  fullWidth = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers, animatedStyle } = useAnimatedPress()
  const inactive = disabled || loading
  // A disabled primary is a quiet grey block, not a faded orange one (dark text on dim orange cannot be read).
  const flat = disabled && variant === 'primary'
  const labelColor: TextColor = flat ? 'ink3' : LABEL_COLOR[variant]
  const fg = colors[labelColor]
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      {...handlers}
      style={[
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        styles[variant],
        pressed && !inactive && styles[`${variant}Pressed`],
        fullWidth && styles.full,
        disabled && !flat && styles.disabled,
        flat && styles.flat,
        !inactive && animatedStyle,
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator
            testID="button-spinner"
            size="small"
            color={fg}
          />
        ) : icon ? (
          <Ionicons name={icon} size={20} color={fg} />
        ) : null}
        <Text variant="label" color={labelColor} dense>
          {label}
        </Text>
      </View>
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
    },
    md: { minHeight: 48 },
    lg: { minHeight: 56 },
    full: { alignSelf: 'stretch' },
    content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    disabled: { opacity: 0.45 },
    flat: { backgroundColor: t.colors.surface3 },
    primary: { backgroundColor: t.colors.brand },
    primaryPressed: { backgroundColor: t.colors.brandPressed },
    secondary: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.ink,
    },
    secondaryPressed: { backgroundColor: t.colors.surface2 },
    plain: { backgroundColor: 'transparent' },
    plainPressed: { backgroundColor: t.colors.brandSoft },
    destructive: { backgroundColor: t.colors.dangerSoft },
    destructivePressed: { backgroundColor: t.colors.surface2 },
  })
