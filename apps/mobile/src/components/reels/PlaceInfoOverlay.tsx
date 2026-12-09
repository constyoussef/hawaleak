import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { crowdLabel, displayName, formatDistance } from '@/lib/format'
import { placeCategory } from '@/lib/categories'
import { MEDIA, crowdColor, radius, space, useTheme } from '@/theme'

/** Title block over a reel: live crowd and tags, name, rating and distance. */
export function PlaceInfoOverlay({ place }: { place: PublicPlace }) {
  const theme = useTheme()
  const statusColor = crowdColor(theme, place.crowdStatus)
  const tags = [placeCategory(place).nameAr, place.district].filter((t): t is string => !!t)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null

  return (
    <View style={styles.container}>
      <View style={styles.tags}>
        <View style={styles.badge}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Text variant="micro" dense style={{ color: statusColor }}>
            {crowdLabel(place.crowdStatus)}
          </Text>
        </View>
        {tags.map((tag) => (
          <View key={tag} style={styles.badge}>
            <Text variant="micro" dense style={styles.onMedia}>
              {tag}
            </Text>
          </View>
        ))}
      </View>

      <Text variant="largeTitle" numberOfLines={2} style={[styles.onMedia, styles.shadow]}>
        {displayName(place)}
      </Text>

      <View style={styles.meta}>
        <Ionicons name="star" size={16} color={MEDIA.star} />
        <Text variant="label" style={[styles.onMedia, styles.shadow]}>
          {place.rating.toFixed(1)}
        </Text>
        {distance ? (
          <>
            <Ionicons name="location-outline" size={16} color={MEDIA.ink2} />
            <Text variant="label" style={[styles.subtle, styles.shadow]}>
              {distance}
            </Text>
          </>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'flex-start', gap: space.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: MEDIA.chip,
    borderWidth: 1,
    borderColor: MEDIA.chipBorder,
  },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  onMedia: { color: MEDIA.ink },
  subtle: { color: MEDIA.ink2 },
  shadow: {
    textShadowColor: MEDIA.textShadow,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
})
