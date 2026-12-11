import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props {
  message: string
  variant?: 'info' | 'warning' | 'success'
}

/** An inline notice: a failed save (warning), a saved one (success) or a plain note. */
export function Banner({ message, variant = 'info' }: Props) {
  const { colors } = useTheme()
  const bg = variant === 'success' ? colors.openSoft : variant === 'warning' ? colors.dangerSoft : colors.brandSoft
  const fg = variant === 'success' ? colors.open : variant === 'warning' ? colors.danger : colors.brandText
  const icon = variant === 'success' ? 'checkmark-circle' : variant === 'warning' ? 'alert-circle' : 'information-circle'
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        padding: space.md,
        borderRadius: radius.md,
        backgroundColor: bg,
      }}
    >
      <Ionicons name={icon} size={18} color={fg} />
      <AppText variant="bodySmall" style={{ flex: 1, color: fg }}>
        {message}
      </AppText>
    </View>
  )
}
