import { memo, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Numeral, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useCategories } from '@/hooks/useCategories'
import { callPlace } from '@/lib/contact'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, formatDistance } from '@/lib/format'
import {
  GLASS,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { BrandIconButton } from '@/components/worlds/shared/BrandButton'
import { cuisineGlyph, cuisineValue, mealPriceLabel } from './cuisines'
import { Glass } from '@/components/worlds/shared/Glass'
import { glow, linear } from '@/theme/gradients'
import { StatusText, statusSpeech } from '@/components/worlds/shared/StatusText'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { placeHref } from './href'

export interface RestaurantCardProps {
  place: PublicPlace
  /** One column: the photo is wider than tall. */
  single?: boolean
}

/**
 * One restaurant in the grid: a glass card with the photo on top (or, with no
 * photo, a warm panel with the cuisine glyph), the name, the status, then the
 * distance and the price band, and a round amber call button. Everything is
 * from `PublicPlace`; no rating, no popularity. Closed places dim the photo
 * only, so the text stays readable.
 *
 * The call button is a sibling of the pressable body, not a child: a nested
 * pressable would hide it from screen readers.
 */
export const RestaurantCard = memo(function RestaurantCard({ place, single = false }: RestaurantCardProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { locale } = useLocale()
  const t = useRestaurantsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const [failed, setFailed] = useState(false)
  const name = displayName(place)
  const photo = !!place.coverImage && !failed
  const closed = place.openStatus?.openNow === false
  const price = mealPriceLabel(place, defs, locale)
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const hasMeta = !!distance || !!price
  const phone = place.phone

  return (
    <Glass testID={`restaurant-card-${place.id}`} style={styles.card}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, statusSpeech(place.openStatus, locale)].join(t.commaSeparator)}
        onPress={() => router.push(placeHref(place.id))}
        {...handlers}
        style={[styles.body, animatedStyle]}
      >
        <View style={[styles.media, single && styles.mediaWide]}>
          {photo ? (
            <>
              <Image
                source={{ uri: place.coverImage! }}
                resizeMode="cover"
                onError={() => setFailed(true)}
                style={StyleSheet.absoluteFill}
              />
              {closed ? (
                <View
                  testID="restaurant-card-dim"
                  style={[StyleSheet.absoluteFill, styles.dim]}
                />
              ) : null}
            </>
          ) : (
            <View testID="restaurant-card-fallback" style={styles.panel}>
              <View style={styles.panelGlow} />
              <MaterialCommunityIcons
                name={cuisineGlyph(cuisineValue(place))}
                size={56}
                color={colors.brandText}
              />
            </View>
          )}
        </View>
        <View style={styles.text}>
          <Text variant="headline" numberOfLines={2}>
            {name}
          </Text>
          <StatusText status={place.openStatus} />
          {hasMeta || phone ? (
            <View style={[styles.meta, !!phone && styles.metaCall]}>
              {parts ? <Numeral value={parts.value} unit={parts.unit} /> : null}
              {price ? (
                <Text variant="caption" color="ink2" numberOfLines={1}>
                  {price}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </AnimatedPressable>
      {phone ? (
        <BrandIconButton
          icon="call"
          accessibilityLabel={t.callPlaceA11y({ name })}
          onPress={() => callPlace(phone, place.id)}
          style={styles.call}
        />
      ) : null}
    </Glass>
  )
})

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: { flex: 1, borderRadius: radius.xl },
    body: { flex: 1 },
    media: {
      aspectRatio: 1,
      backgroundColor: t.colors.surface3,
      overflow: 'hidden',
    },
    mediaWide: { aspectRatio: 16 / 10 },
    dim: { backgroundColor: GLASS.dim },
    panel: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
      experimental_backgroundImage: linear('to bottom', [
        [t.colors.brandSoft, '0%'],
        [t.colors.surface2, '100%'],
      ]),
    },
    panelGlow: {
      position: 'absolute',
      width: 220,
      height: 220,
      experimental_backgroundImage: glow(GLASS.glow[0], GLASS.glow[1]),
    },
    text: { flex: 1, padding: space.md, gap: space.sm },
    // Bottom block: reserves the corner the call button sits in.
    meta: {
      marginTop: 'auto',
      gap: space.hair,
      minHeight: 44,
      justifyContent: 'flex-end',
    },
    metaCall: { paddingEnd: 44 + space.sm },
    call: { position: 'absolute', bottom: space.md, end: space.md },
  })
