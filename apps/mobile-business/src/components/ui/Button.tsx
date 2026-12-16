import { ActivityIndicator, Pressable, type PressableProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props extends Omit<PressableProps, 'children' | 'style'> {
  label: string
  variant?: 'primary' | 'secondary' | 'danger'
  /** Busy: shows a spinner and ignores taps. */
  loading?: boolean
}

/** Primary buttons are 52 high (plan section 6); every button is at least 48. */
export function Button({ label, variant = 'primary', disabled, loading, ...rest }: Props) {
  const { colors } = useTheme()
  const primary = variant === 'primary'
  const danger = variant === 'danger'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      {...rest}
      style={({ pressed }) => ({
        minHeight: primary ? 52 : 48,
        borderRadius: radius.md,
        paddingHorizontal: space.xl,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary
          ? pressed
            ? colors.brandPressed
            : colors.brand
          : danger
            ? pressed
              ? colors.surface2
              : colors.dangerSoft
            : pressed
              ? colors.surface3
              : colors.panel,
        borderWidth: primary || danger ? 0 : 1,
        borderColor: colors.panelBorder,
        opacity: disabled ? 0.45 : 1,
        flexDirection: 'row',
        gap: space.sm,
        ...(primary ? { shadowColor: colors.brand, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 } : null),
      })}
    >
      {loading ? <ActivityIndicator color={primary ? colors.onBrand : colors.ink} /> : null}
      <AppText
        variant="headline"
        style={{ color: primary ? colors.onBrand : danger ? colors.danger : colors.brandText }}
      >
        {label}
      </AppText>
    </Pressable>
  )
}
