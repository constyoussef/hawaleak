import { Pressable, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { Ionicons } from '@expo/vector-icons'
import { AppText } from '@/components/ui'
import { shopText, type Need } from '@/lib/shopFront'
import { radius, space, useTheme } from '@/theme'

/** The few things that need the owner. Warnings use amber with words; the rest a brand dot. */
export function NeedsList({ needs, onOpen }: { needs: Need[]; onOpen: () => void }) {
  const { colors } = useTheme()
  const { locale, isRTL } = useLocale()
  const SHOP_TEXT = shopText(locale)
  if (needs.length === 0) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Ionicons name="checkmark-circle" size={20} color={colors.liveText} />
        <AppText variant="body" tone="ink2">
          {SHOP_TEXT.allGood}
        </AppText>
      </View>
    )
  }
  return (
    <View
      style={{
        backgroundColor: colors.panel,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.panelBorder,
        paddingHorizontal: space.lg,
      }}
    >
      {needs.map((n, i) => (
        <Pressable
          key={n.key}
          accessibilityRole="button"
          accessibilityLabel={`${n.title}. ${n.hint}`}
          onPress={onOpen}
          style={({ pressed }) => ({
            minHeight: 64,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            paddingVertical: space.md,
            borderTopWidth: i === 0 ? 0 : 1,
            borderTopColor: colors.panelBorder,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: radius.pill,
              backgroundColor: n.tone === 'warn' ? colors.closingSoon : colors.brand,
            }}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="headline">{n.title}</AppText>
            <AppText variant="caption" tone="ink2">
              {n.hint}
            </AppText>
          </View>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.ink3} />
        </Pressable>
      ))}
    </View>
  )
}
