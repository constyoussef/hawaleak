import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { CategoryIcon, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useHomeStrings } from '@/i18n/home'
import { placeCategory } from '@/lib/categories'
import { displayName, distanceParts, openStatusLabel } from '@/lib/format'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** Width of a small card in a horizontal strip. */
export const MINI_CARD_WIDTH = 150

/** A small card for a horizontal strip: category icon, name, open status and distance. Opens the place. */
export function MiniPlaceCard({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const strings = useHomeStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const category = placeCategory(place)
  const name = displayName(place)
  const status = openStatusLabel(place.openStatus)
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const distance = parts ? `⁦${parts.value}⁩ ${parts.unit}` : null
  const tone = status.tone === 'open' ? 'open' : status.tone === 'closingSoon' ? 'closingSoon' : status.tone === 'closed' ? 'closed' : 'ink3'
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[name, status.text, distance].filter(Boolean).join(strings.grid.commaSeparator)}
      onPress={() => router.push(`/place/${place.id}`)}
      {...handlers}
      style={[styles.card, animatedStyle]}
    >
      <CategoryIcon icon={category.icon} colorKey={category.colorKey} size={32} />
      <View style={styles.texts}>
        <Text variant="label" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" color={tone} numberOfLines={1}>
          {status.text}
        </Text>
        {distance ? (
          <Text variant="caption" color="ink2" numberOfLines={1}>
            {distance}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      width: MINI_CARD_WIDTH,
      minHeight: 44,
      gap: space.sm,
      padding: space.md,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    texts: { gap: 2 },
  })
