import { Image, Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { OwnerPlace } from '@hawaleak/types'
import { AppText } from '@/components/ui'
import { SHOP_TEXT, hoursSummary, photoCount } from '@/lib/shopFront'
import { radius, space, useTheme } from '@/theme'

/**
 * "What people see": the shop as the customers' app shows it, built from the
 * branch data. Each row opens the branch screen where it is edited.
 */
export function PreviewCard({ place, canEdit, onEdit }: { place: OwnerPlace; canEdit: boolean; onEdit: () => void }) {
  const { colors } = useTheme()
  const cover = place.coverImage ?? place.images?.[0] ?? null
  const photos = photoCount(place)
  const rows: { key: string; label: string; value: string; muted?: boolean }[] = [
    { key: 'name', label: SHOP_TEXT.name, value: place.nameAr || place.name },
    { key: 'hours', label: SHOP_TEXT.hours, value: hoursSummary(place) },
    {
      key: 'phone',
      label: SHOP_TEXT.phone,
      value: place.phone ?? SHOP_TEXT.notSet,
      muted: !place.phone,
    },
    { key: 'delivery', label: SHOP_TEXT.delivery, value: place.hasDelivery ? SHOP_TEXT.delivers : SHOP_TEXT.noDelivery },
    {
      key: 'photos',
      label: SHOP_TEXT.photos,
      value: photos > 0 ? `${photos} صور` : SHOP_TEXT.notSet,
      muted: photos === 0,
    },
  ]
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.separator,
        overflow: 'hidden',
      }}
    >
      {cover ? (
        <Image
          source={{ uri: cover }}
          accessibilityIgnoresInvertColors
          style={{ height: 132, width: '100%', backgroundColor: colors.brandSoft }}
        />
      ) : (
        <View
          style={{
            height: 96,
            backgroundColor: colors.brandSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="storefront-outline" size={36} color={colors.brandText} />
        </View>
      )}
      {rows.map((r) => (
        <Pressable
          key={r.key}
          accessibilityRole="button"
          accessibilityLabel={`${r.label}: ${r.value}`}
          onPress={onEdit}
          style={({ pressed }) => ({
            minHeight: 56,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            paddingHorizontal: space.lg,
            paddingVertical: space.sm,
            borderTopWidth: 1,
            borderTopColor: colors.separator,
            backgroundColor: pressed ? colors.surface2 : colors.surface,
          })}
        >
          <AppText variant="caption" tone="ink3" style={{ width: 64 }}>
            {r.label}
          </AppText>
          <AppText variant="headline" tone={r.muted ? 'ink3' : 'ink'} style={{ flex: 1 }} numberOfLines={1}>
            {r.value}
          </AppText>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.separator,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={canEdit ? 'pencil' : 'chevron-back'} size={14} color={colors.brandText} />
          </View>
        </Pressable>
      ))}
    </View>
  )
}
