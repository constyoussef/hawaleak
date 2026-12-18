import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import { Text, Thumbnail } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import type { DetailTint } from '@/components/places/DetailsSection'
import { isImageUrl } from '@/lib/media'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** An item preview on the card: name and (optional) price. Comes from the menu catalogue (ADR-059), which is not built yet. */
export interface MenuPreviewItem {
  id: string
  name: string
  price?: string
}

/** How many item previews the card shows at most. */
export const MENU_PREVIEW_MAX = 3

/**
 * «المنيو»: a tile (the menu photo when it is an image, else an icon), the
 * title, a one-line subtitle and «شوف الكل» at the end. `previews` is empty
 * today: when the catalogue exists, up to 3 items render under the row.
 * Nothing here invents an item.
 */
export function RestaurantMenuCard({
  menuUrl,
  tint,
  onPress,
  previews = [],
}: {
  menuUrl: string
  tint: DetailTint
  onPress: () => void
  previews?: MenuPreviewItem[]
}) {
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const styles = useThemedStyles(makeStyles)
  const t = useRestaurantsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const shown = previews.slice(0, MENU_PREVIEW_MAX)
  return (
    <AnimatedPressable
      testID="menu-card"
      accessibilityRole="button"
      accessibilityLabel={t.openMenuCardA11y}
      onPress={onPress}
      {...handlers}
      style={[styles.card, animatedStyle]}
    >
      <View style={styles.row}>
        {isImageUrl(menuUrl) ? (
          <Thumbnail uri={menuUrl} size={52} />
        ) : (
          <View testID="menu-card-icon" style={[styles.tile, { backgroundColor: tint.soft }]}>
            <Ionicons name="restaurant-outline" size={26} color={tint.fg} />
          </View>
        )}
        <View style={styles.text}>
          <Text variant="headline">{t.menu}</Text>
          <Text variant="caption" color="ink2" numberOfLines={1}>
            {t.menuCardSubtitle}
          </Text>
        </View>
        <Text variant="label" color="brandText" dense>
          {t.seeAll}
        </Text>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.ink3} />
      </View>
      {shown.length > 0 ? (
        <View testID="menu-card-previews" style={styles.previews}>
          {shown.map((item) => (
            <View key={item.id} style={styles.preview}>
              <Text variant="body" style={styles.text} numberOfLines={1}>
                {item.name}
              </Text>
              {item.price ? (
                <Text variant="body" color="ink2">
                  {item.price}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      padding: space.md,
      gap: space.md,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    tile: {
      width: 52,
      height: 52,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: { flex: 1, gap: space.hair },
    previews: { gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: t.colors.separator },
    preview: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  })
