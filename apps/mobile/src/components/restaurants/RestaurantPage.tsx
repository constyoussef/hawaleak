import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import type { DetailGroup, DetailItem } from '@/components/places/DetailsSection'
import { commonFactItems, priceText } from '@/components/places/placeFacts'
import { trueLabels } from '@/components/worlds/shared/facts'
import { ProfileShell } from '@/components/worlds/profile/ProfileShell'
import { useTint } from '@/components/worlds/shared/tint'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { usePlaceStrings } from '@/i18n/place'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { placeCuisine } from './cuisines'
import { RestaurantMenuCard } from './RestaurantMenuCard'

/** The route of a restaurant's menu screen. */
export const menuHref = (id: string) => ({ pathname: '/place/[id]/menu' as const, params: { id } })

/**
 * The restaurant page: the shared place page (short photo header, title,
 * status, call / WhatsApp / directions) with the two small stat boxes and the
 * menu card under the actions, and only true facts under «التفاصيل».
 */
export function RestaurantPage({ place }: { place: PublicPlace }) {
  const category = placeCategory(place)
  const tint = useTint(category.colorKey)
  const router = useRouter()
  const { locale } = useLocale()
  const t = useRestaurantsStrings()
  const placeT = usePlaceStrings()
  const categories = useCategories()
  const defs = useMemo(() => definitionsFor(categories, category.id), [categories, category.id])
  const cuisine = placeCuisine(place, defs, locale)

  const flags = trueLabels(place, defs, ['outdoorSeating', 'tableReservation', 'walkIn']).map((x) => x.key)
  const flag = (key: string, icon: DetailItem['icon']): DetailItem[] =>
    flags.includes(key)
      ? trueLabels(place, defs, [key]).map((x) => ({ key, icon, label: x.label }))
      : []
  const common = commonFactItems(place, placeT)
  const items: DetailItem[] = [
    ...(cuisine
      ? [{ key: 'cuisine', icon: 'restaurant-outline' as const, label: t.cuisineLabel, value: cuisine.label }]
      : []),
    ...common.filter((i) => i.key === 'delivery'),
    ...flag('outdoorSeating', 'sunny-outline'),
    ...flag('tableReservation', 'calendar-outline'),
    ...common.filter((i) => i.key === 'cards'),
    ...flag('walkIn', 'walk-outline'),
  ]
  const details: DetailGroup[] = [{ key: 'facts', items }]

  const price = priceText(place, defs, 'mealPrice', ['avgMealPrice'], locale)
  const opening = (
    <>
      <RestaurantStats price={price} delivers={place.hasDelivery} hasPhone={!!place.phone} />
      {place.menuUrl ? (
        <RestaurantMenuCard
          menuUrl={place.menuUrl}
          tint={tint}
          onPress={() => router.push(menuHref(place.id))}
        />
      ) : null}
    </>
  )
  return <ProfileShell place={place} tint={tint} subtype={cuisine?.label} opening={opening} details={details} commonFacts={false} />
}

/**
 * Two small boxes: the average meal (the place's price band) and delivery.
 * A box with no data is not drawn; nothing renders when neither has any.
 */
export function RestaurantStats({
  price,
  delivers,
  hasPhone,
}: {
  price: string | null
  delivers: boolean
  hasPhone: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const t = useRestaurantsStrings()
  if (!price && !delivers) return null
  return (
    <View testID="restaurant-stats" style={styles.row}>
      {price ? (
        <View testID="stat-meal-price" accessible style={styles.box}>
          <Text variant="caption" color="ink2">
            {t.avgMealStat}
          </Text>
          <Text variant="headline">{price}</Text>
        </View>
      ) : null}
      {delivers ? (
        <View testID="stat-delivery" accessible style={styles.box}>
          <Text variant="caption" color="ink2">
            {t.deliveryStat}
          </Text>
          <Text variant="headline">{t.deliveryAvailable}</Text>
          {hasPhone ? (
            <Text variant="caption" color="ink2">
              {t.orderByPhone}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}


const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: space.sm },
    box: {
      flex: 1,
      gap: space.hair,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
  })
