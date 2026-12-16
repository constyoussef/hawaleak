import { Image, Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { OwnerPlace } from '@hawaleak/types'
import { AppText, StatusPill } from '@/components/ui'
import { SHOP_TEXT, photoCount, todayHours } from '@/lib/shopFront'
import { radius, space, useTheme } from '@/theme'
import { Scrim } from './Scrim'

type IconName = React.ComponentProps<typeof Ionicons>['name']

/**
 * "What people see": a small phone showing the shop's page the way the
 * customers' app draws it, built only from the branch data. Every fact on it
 * is tappable and opens the branch screen where it is edited.
 */
export function PreviewCard({ place, canEdit, onEdit }: { place: OwnerPlace; canEdit: boolean; onEdit: () => void }) {
  const { colors } = useTheme()
  const cover = place.coverImage ?? place.images?.[0] ?? null
  const photos = photoCount(place)
  const openNow = place.openStatus ? place.openStatus.openNow : null
  const facts: { key: string; icon: IconName; text: string; muted?: boolean }[] = [
    {
      key: 'hours',
      icon: 'time-outline',
      text: todayHours(place),
      muted: (place.hours ?? []).length === 0 && !place.isOpen24Hours,
    },
    { key: 'delivery', icon: 'bicycle-outline', text: place.hasDelivery ? SHOP_TEXT.delivers : SHOP_TEXT.noDelivery },
    {
      key: 'photos',
      icon: 'images-outline',
      text: photos > 0 ? `${photos} صور` : SHOP_TEXT.notSet,
      muted: photos === 0,
    },
  ]
  return (
    <View style={{ gap: space.md }}>
      <View
        style={{
          alignSelf: 'center',
          width: '100%',
          maxWidth: 360,
          borderRadius: 36,
          padding: space.sm,
          backgroundColor: colors.sign,
          borderWidth: 1,
          borderColor: colors.panelBorder,
          shadowColor: colors.brand,
          shadowOpacity: 0.35,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 12 },
          elevation: 6,
        }}
      >
        <View style={{ borderRadius: 30, overflow: 'hidden', backgroundColor: colors.surface }}>
          <View style={{ height: 196, backgroundColor: colors.brandSoft, justifyContent: 'flex-end' }}>
            {cover ? (
              <Image
                source={{ uri: cover }}
                accessibilityIgnoresInvertColors
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              />
            ) : (
              <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 56, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="storefront-outline" size={44} color={colors.brandText} />
              </View>
            )}
            <Scrim color={colors.sign} height={120} />
            <View
              style={{
                position: 'absolute',
                top: space.md,
                alignSelf: 'center',
                width: 72,
                height: 6,
                borderRadius: radius.pill,
                backgroundColor: colors.sign,
                opacity: 0.8,
              }}
            />
            <View style={{ position: 'absolute', bottom: space.md, left: space.lg, right: space.lg, gap: space.xs }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${SHOP_TEXT.name}: ${place.nameAr || place.name}`} onPress={onEdit}>
                <AppText variant="heading" numberOfLines={2} style={{ color: colors.onSign }}>
                  {place.nameAr || place.name}
                </AppText>
              </Pressable>
              {openNow !== null ? (
                <StatusPill open={openNow} label={openNow ? SHOP_TEXT.openNow : SHOP_TEXT.closedNow} />
              ) : null}
            </View>
          </View>
          <View style={{ padding: space.lg, gap: space.md, backgroundColor: colors.surface }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {facts.map((f) => (
                <Pressable
                  key={f.key}
                  accessibilityRole="button"
                  accessibilityLabel={f.text}
                  onPress={onEdit}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.xs,
                    paddingHorizontal: space.md,
                    borderRadius: radius.pill,
                    backgroundColor: pressed ? colors.surface3 : colors.surface2,
                    borderWidth: 1,
                    borderColor: colors.panelBorder,
                  })}
                >
                  <Ionicons name={f.icon} size={16} color={f.muted ? colors.ink3 : colors.brandText} />
                  <AppText variant="label" tone={f.muted ? 'ink3' : 'ink'}>
                    {f.text}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${SHOP_TEXT.phone}: ${place.phone ?? SHOP_TEXT.notSet}`}
              onPress={onEdit}
              style={({ pressed }) => ({
                minHeight: 52,
                borderRadius: radius.pill,
                backgroundColor: pressed ? colors.brandPressed : colors.brand,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: space.sm,
                opacity: place.phone ? 1 : 0.6,
              })}
            >
              <Ionicons name="call" size={18} color={colors.onBrand} />
              <AppText variant="headline" style={{ color: colors.onBrand }}>
                {place.phone ? 'اتصل' : SHOP_TEXT.notSet}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
      <AppText variant="caption" tone="ink3" center>
        {canEdit ? 'دوس على أي حاجة في الصفحة عشان تعدّلها.' : 'دي صفحة محلك زي ما الناس بتشوفها.'}
      </AppText>
    </View>
  )
}
