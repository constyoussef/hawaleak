import { Pressable } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

/** A small toggle pill (a weekday off, etc.). */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        borderRadius: radius.pill,
        backgroundColor: selected ? colors.brandSoft : colors.surface2,
        borderWidth: 1,
        borderColor: selected ? colors.brandText : colors.separator,
      }}
    >
      <AppText variant="label" style={{ color: selected ? colors.brandText : colors.ink2 }}>
        {label}
      </AppText>
    </Pressable>
  )
}
