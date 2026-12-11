import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from '@/components/ui'

/** Header placeholder for choosing among the owner's businesses. Disabled until accounts exist. */
export function BusinessSwitcher() {
  const { colors } = useTheme()
  return (
    <View
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      accessibilityLabel="اختار نشاطك · قريباً"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        backgroundColor: colors.surface2,
        borderRadius: radius.pill,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        opacity: 0.7,
      }}
    >
      <Ionicons name="storefront-outline" size={16} color={colors.ink2} />
      <AppText variant="label" tone="ink2">
        اختار نشاطك · قريباً
      </AppText>
      <Ionicons name="chevron-down" size={14} color={colors.ink3} />
    </View>
  )
}
