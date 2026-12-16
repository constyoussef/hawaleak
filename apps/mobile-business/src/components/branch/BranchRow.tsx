import { Pressable, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { Ionicons } from '@expo/vector-icons'
import { AppText, StatusPill, Surface } from '@/components/ui'
import { activeOverride, overrideLabel } from '@/lib/ownerStatus'
import { radius, space, useTheme } from '@/theme'

export const BRANCH_TEXT = { open: 'فاتح دلوقتي', closed: 'مقفول دلوقتي' } as const

/** A branch card: name, open/closed, any override. Tapping opens its hub. */
export function BranchRow({ place }: { place: OwnerPlace }) {
  const { colors } = useTheme()
  const router = useRouter()
  const override = activeOverride(place)
  const openNow = place.openStatus ? place.openStatus.openNow : null
  const name = place.nameAr || place.name
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={() => router.push({ pathname: '/branch/[id]', params: { id: place.id } } as unknown as Href)}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Surface style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 88 }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: radius.md,
            backgroundColor: openNow ? colors.openSoft : colors.surface2,
            borderWidth: 1,
            borderColor: openNow ? colors.live : colors.panelBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="storefront" size={26} color={openNow ? colors.liveText : colors.ink3} />
        </View>
        <View style={{ flex: 1, gap: space.sm }}>
          <AppText variant="headline" numberOfLines={2}>
            {name}
          </AppText>
          {openNow !== null ? (
            <StatusPill open={openNow} label={openNow ? BRANCH_TEXT.open : BRANCH_TEXT.closed} />
          ) : null}
          {override ? (
            <AppText variant="caption" tone="ink2">
              {overrideLabel(override)}
            </AppText>
          ) : null}
        </View>
        <Ionicons name="chevron-back" size={20} color={colors.ink3} />
      </Surface>
    </Pressable>
  )
}
