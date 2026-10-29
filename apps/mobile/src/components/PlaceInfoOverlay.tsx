import { View, Text, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PublicPlace } from '@hawaleak/types'
import { DARK, FONT, MEDIA, crowdColor, radius, space } from '@/theme'
import {
  crowdLabel,
  displayName,
  formatDistance,
  placeTypeLabel,
} from '@/lib/format'

interface PlaceInfoOverlayProps {
  place: PublicPlace
}

/** Title block over media. Laid out by the parent's footer row. */
export const PlaceInfoOverlay: React.FC<PlaceInfoOverlayProps> = ({
  place,
}) => {
  const statusColor = crowdColor(DARK, place.crowdStatus)
  const statusText = crowdLabel(place.crowdStatus)
  const tags = [placeTypeLabel(place.type), place.district].filter(
    (t): t is string => !!t,
  )
  const title = displayName(place)
  const rating = place.rating.toFixed(1)
  const distanceText =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null

  return (
    <View style={styles.container}>
      {/* Category Tags Row (RTL) */}
      <View style={styles.tagsRow}>
        <View style={styles.badge}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusText, { color: statusColor }]}>
            {statusText}
          </Text>
        </View>

        {tags.map((tag, idx) => (
          <View key={idx} style={styles.badge}>
            <Text style={styles.tagText}>{tag}</Text>
          </View>
        ))}
      </View>

      {/* Place Title */}
      <Text style={styles.title}>{title}</Text>

      {/* Rating & Distance Meta Info Row */}
      <View style={styles.metaRow}>
        <View style={styles.ratingBox}>
          <Ionicons name="star" size={16} color={MEDIA.star} />
          <Text style={styles.ratingText}>{rating}</Text>
        </View>

        {distanceText && (
          <>
            <Text style={styles.separator}>|</Text>
            <View style={styles.distanceBox}>
              <Ionicons name="location-outline" size={16} color={MEDIA.ink3} />
              <Text style={styles.distanceText}>{distanceText}</Text>
            </View>
          </>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 8,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 1,
    borderRadius: radius.pill,
    backgroundColor: MEDIA.chip,
    borderWidth: 1,
    borderColor: MEDIA.chipBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: FONT.bold,
    writingDirection: 'rtl',
    fontSize: 12,
  },
  tagText: {
    color: MEDIA.ink,
    fontFamily: FONT.semibold,
    writingDirection: 'rtl',
    fontSize: 12,
  },
  title: {
    color: MEDIA.ink,
    fontFamily: FONT.bold,
    writingDirection: 'rtl',
    fontSize: 32,
    textShadowColor: MEDIA.textShadow,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    color: MEDIA.ink,
    fontFamily: FONT.bold,
    writingDirection: 'rtl',
    fontSize: 15,
  },
  separator: {
    color: MEDIA.ink2,
    fontFamily: FONT.regular,
    writingDirection: 'rtl',
    fontSize: 14,
  },
  distanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    color: MEDIA.ink3,
    fontFamily: FONT.medium,
    writingDirection: 'rtl',
    fontSize: 13,
  },
})
