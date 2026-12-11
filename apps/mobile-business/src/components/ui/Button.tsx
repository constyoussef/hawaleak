import { ActivityIndicator, Pressable, type PressableProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props extends Omit<PressableProps, 'children' | 'style'> {
  label: string
  variant?: 'primary' | 'secondary' | 'danger'
  /** Busy: shows a spinner and ignores taps. */
  loading?: boolean
}

export function Button({ label, variant = 'primary', disabled, loading, ...rest }: Props) {
  const { colors } = useTheme()
  const primary = variant === 'primary'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      {...rest}
      style={({ pressed }) => ({
        minHeight: 48,
        borderRadius: radius.md,
        paddingHorizontal: space.xl,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary
          ? pressed
            ? colors.brandPressed
            : colors.brand
          : variant === 'danger'
            ? colors.dangerSoft
            : colors.surface2,
        opacity: disabled ? 0.45 : 1,
        flexDirection: 'row',
        gap: space.sm,
      })}
    >
      {loading ? <ActivityIndicator color={primary ? colors.onBrand : colors.ink} /> : null}
      <AppText
        variant="headline"
        style={{ color: primary ? colors.onBrand : variant === 'danger' ? colors.danger : colors.ink }}
      >
        {label}
      </AppText>
    </Pressable>
  )
}
