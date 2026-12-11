import { Pressable, type PressableProps } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props extends Omit<PressableProps, 'children' | 'style'> {
  label: string
  variant?: 'primary' | 'secondary'
}

export function Button({ label, variant = 'primary', disabled, ...rest }: Props) {
  const { colors } = useTheme()
  const primary = variant === 'primary'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      style={({ pressed }) => ({
        minHeight: 48,
        borderRadius: radius.md,
        paddingHorizontal: space.xl,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? (pressed ? colors.brandPressed : colors.brand) : colors.surface2,
        opacity: disabled ? 0.45 : 1,
      })}
    >
      <AppText
        variant="headline"
        style={{ color: primary ? colors.onBrand : colors.ink }}
      >
        {label}
      </AppText>
    </Pressable>
  )
}
