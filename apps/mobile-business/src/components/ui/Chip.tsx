import { Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

/** A small toggle pill (a weekday off, etc.). */
export function Chip({ label, selected, onPress, strong }: { label: string; selected: boolean; onPress: () => void; strong?: boolean }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: strong ? 44 : undefined,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        borderRadius: radius.pill,
        backgroundColor: selected ? (strong ? colors.brand : colors.brandSoft) : colors.surface2,
        borderWidth: 1,
        borderColor: selected ? (strong ? colors.brand : colors.brandText) : colors.separator,
      }}
    >
      {strong && selected ? <Ionicons name="checkmark" size={16} color={colors.onBrand} /> : null}
      <AppText variant="label" style={{ color: selected ? (strong ? colors.onBrand : colors.brandText) : colors.ink2 }}>
        {label}
      </AppText>
    </Pressable>
  )
}
