import { View } from 'react-native'
import { useBusinessCore } from '@/i18n/businessCore'
import { radius, space, useTheme } from '@/theme'

/** A calm placeholder of the shop front while the branches load. */
export function ShopSkeleton() {
  const { colors } = useTheme()
  const core = useBusinessCore()
  const block = (h: number, w: number | `${number}%`) => (
    <View style={{ height: h, width: w, borderRadius: radius.md, backgroundColor: colors.surface2 }} />
  )
  return (
    <View
      accessibilityLabel={core.loading}
      accessibilityLiveRegion="polite"
      style={{ gap: space.lg, padding: space.lg }}
    >
      {block(132, '100%')}
      {block(40, '60%')}
      {block(220, '100%')}
    </View>
  )
}
