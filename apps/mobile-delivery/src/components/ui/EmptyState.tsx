import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface EmptyStateProps {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  /** Secondary line; defaults to the "coming soon" marker. */
  note?: string
}

export function EmptyState({ icon, title, note = 'قريباً' }: EmptyStateProps) {
  const { colors } = useTheme()
  return (
    <View style={{ alignItems: 'center', gap: space.sm, padding: space.xxl }}>
      <Ionicons name={icon} size={36} color={colors.ink3} />
      <AppText variant="headline" center>
        {title}
      </AppText>
      <AppText variant="bodySmall" tone="ink3" center>
        {note}
      </AppText>
    </View>
  )
}
