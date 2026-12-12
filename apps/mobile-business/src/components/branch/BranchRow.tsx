import { Pressable, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { AppText, Surface } from '@/components/ui'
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
    >
      <Surface style={{ gap: space.sm }}>
        <AppText variant="headline">{name}</AppText>
        {openNow !== null ? (
          <View style={{ flexDirection: 'row' }}>
            <View
              style={{
                backgroundColor: openNow ? colors.openSoft : colors.surface2,
                borderRadius: radius.pill,
                paddingHorizontal: space.md,
                paddingVertical: space.xs,
              }}
            >
              <AppText variant="label" style={{ color: openNow ? colors.open : colors.closed }}>
                {openNow ? BRANCH_TEXT.open : BRANCH_TEXT.closed}
              </AppText>
            </View>
          </View>
        ) : null}
        {override ? (
          <AppText variant="bodySmall" tone="ink2">
            {overrideLabel(override)}
          </AppText>
        ) : null}
      </Surface>
    </Pressable>
  )
}
