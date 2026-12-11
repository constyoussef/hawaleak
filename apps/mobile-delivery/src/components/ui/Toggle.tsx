import { Switch } from 'react-native'
import { useTheme } from '@/theme'

interface ToggleProps {
  value: boolean
  onValueChange?: (value: boolean) => void
  disabled?: boolean
  label: string
}

export function Toggle({ value, onValueChange, disabled, label }: ToggleProps) {
  const { colors } = useTheme()
  return (
    <Switch
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, checked: value }}
      value={value}
      disabled={disabled}
      onValueChange={onValueChange}
      trackColor={{ false: colors.surface3, true: colors.brand }}
      thumbColor={colors.surface}
    />
  )
}
