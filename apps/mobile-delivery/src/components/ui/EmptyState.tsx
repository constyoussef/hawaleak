import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useDeliveryStrings } from '@/i18n/delivery'
import { space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface EmptyStateProps {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  /** Secondary line; defaults to the "coming soon" marker. */
  note?: string
}

export function EmptyState({ icon, title, note }: EmptyStateProps) {
  const { colors } = useTheme()
  const s = useDeliveryStrings()
  const resolvedNote = note === undefined ? s.comingSoon : note
  return (
    <View style={{ alignItems: 'center', gap: space.md, padding: space.xxl }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.brandSoft,
        }}
      >
        <Ionicons name={icon} size={34} color={colors.brandText} />
      </View>
      <AppText variant="sectionHeading" center>
        {title}
      </AppText>
      {resolvedNote ? (
        <AppText variant="body" tone="ink2" center>
          {resolvedNote}
        </AppText>
      ) : null}
    </View>
  )
}
