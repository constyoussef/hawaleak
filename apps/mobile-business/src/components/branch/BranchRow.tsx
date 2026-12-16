import { Pressable, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { Ionicons } from '@expo/vector-icons'
import { AppText, StatusPill, Surface } from '@/components/ui'
import { activeOverride, overrideLabel } from '@/lib/ownerStatus'
import { space, useTheme } from '@/theme'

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
      <Surface style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72 }}>
        <View style={{ flex: 1, gap: space.sm }}>
          <AppText variant="headline">{name}</AppText>
          {openNow !== null ? (
            <StatusPill open={openNow} label={openNow ? BRANCH_TEXT.open : BRANCH_TEXT.closed} />
          ) : null}
          {override ? (
            <AppText variant="bodySmall" tone="ink2">
              {overrideLabel(override)}
            </AppText>
          ) : null}
        </View>
        <Ionicons name="chevron-back" size={20} color={colors.ink3} />
      </Surface>
    </Pressable>
  )
}
