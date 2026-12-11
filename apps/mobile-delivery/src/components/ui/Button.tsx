import { Pressable } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface ButtonProps {
  label: string
  onPress?: () => void
  disabled?: boolean
}

export function Button({ label, onPress, disabled }: ButtonProps) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.xl,
        borderRadius: radius.md,
        backgroundColor: disabled ? colors.surface3 : pressed ? colors.brandPressed : colors.brand,
      })}
    >
      <AppText variant="label" style={{ color: disabled ? colors.ink3 : colors.onBrand }}>
        {label}
      </AppText>
    </Pressable>
  )
}
