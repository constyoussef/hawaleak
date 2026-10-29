import { View, Image, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText, IconButton, Surface } from '@/components/ui'
import {
  crowdColor,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import type { PublicPlace } from '@hawaleak/types'
import { useSavedStore } from '@/store/useSavedStore'
import {
  crowdLabel,
  displayName,
  formatDistance,
  placeTypeLabel,
} from '@/lib/format'

interface MapPlaceCardProps {
  place: PublicPlace
  onPressDirections?: (place: PublicPlace) => void
  onPressDetails?: (place: PublicPlace) => void
  onToggleBookmark?: (place: PublicPlace) => void
}

/** Floating place sheet over the map. Render inside <BottomOverlay>. */
export const MapPlaceCard: React.FC<MapPlaceCardProps> = ({
  place,
  onPressDirections,
  onPressDetails,
  onToggleBookmark,
}) => {
  const theme = useTheme()
  const { colors } = theme
  const styles = useThemedStyles(makeStyles)
  const crowd = crowdColor(theme, place.crowdStatus)
  const isSaved = useSavedStore((st) => !!st.saved[place.id])
  const subtitle = [
    placeTypeLabel(place.type),
    place.district,
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null,
  ]
    .filter(Boolean)
    .join(' • ')

  return (
    <Surface variant="raised" radius={radius.xl} style={styles.cardContainer}>
      <View style={styles.inner}>
        {/* Top Drag Indicator Dash */}
        <View style={styles.dragHandleContainer}>
          <View style={styles.dragHandle} />
        </View>

        {/* Main Place Info Content Row (RTL) */}
        <View style={styles.contentRow}>
          {/* Left Side (RTL End): Venue Image Thumbnail */}
          <Image
            source={place.coverImage ? { uri: place.coverImage } : undefined}
            style={styles.thumbnail}
            resizeMode="cover"
          />

          {/* Center: Details & Metadata Column */}
          <View style={styles.infoColumn}>
            <AppText variant="headline" numberOfLines={1}>
              {displayName(place)}
            </AppText>
            <AppText variant="caption" color="ink2">
              {subtitle}
            </AppText>

            {/* Crowd Status & Rating Meta Row */}
            <View style={styles.metaRow}>
              <View style={styles.ratingBadge}>
                <Ionicons name="star" size={14} color={colors.star} />
                <AppText variant="label">{place.rating.toFixed(1)}</AppText>
              </View>

              <View style={styles.crowdBadge}>
                <View style={[styles.crowdDot, { backgroundColor: crowd }]} />
                <AppText variant="caption" style={{ color: crowd }}>
                  {crowdLabel(place.crowdStatus)}
                </AppText>
              </View>
            </View>
          </View>

          {/* Right Side (RTL Start): Bookmark Button */}
          <IconButton
            icon={isSaved ? 'bookmark' : 'bookmark-outline'}
            iconSize={20}
            color={isSaved ? colors.accent : undefined}
            accessibilityLabel={isSaved ? 'إزالة من المحفوظات' : 'حفظ'}
            onPress={() => onToggleBookmark?.(place)}
          />
        </View>

        {/* Bottom Action CTAs Row (RTL) */}
        <View style={styles.actionRow}>
          {/* Directions — primary, solid brand */}
          <TouchableOpacity
            style={styles.directionsButton}
            onPress={() => onPressDirections?.(place)}
            activeOpacity={0.85}
          >
            <Ionicons
              name="navigate-outline"
              size={20}
              color={colors.onBrand}
            />
            <AppText variant="label" color="onBrand">
              الاتجاهات
            </AppText>
          </TouchableOpacity>

          {/* Details — secondary */}
          <TouchableOpacity
            style={styles.detailsButton}
            onPress={() => onPressDetails?.(place)}
            activeOpacity={0.8}
          >
            <Ionicons
              name="information-circle-outline"
              size={20}
              color={colors.ink}
            />
            <AppText variant="label">التفاصيل</AppText>
          </TouchableOpacity>
        </View>
      </View>
    </Surface>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    cardContainer: {
      marginHorizontal: space.md + 2,
      marginBottom: space.md,
    },
    inner: {
      paddingHorizontal: space.lg,
      paddingTop: space.md - 2,
      paddingBottom: space.lg,
    },
    dragHandleContainer: {
      alignItems: 'center',
      marginBottom: space.md,
    },
    dragHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: t.colors.ink3,
      opacity: 0.5,
    },
    contentRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: space.md,
    },
    thumbnail: {
      width: 82,
      height: 82,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface2,
    },
    infoColumn: {
      flex: 1,
      alignItems: 'flex-start',
      gap: space.xs,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md - 2,
      marginTop: space.xs,
    },
    ratingBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    crowdBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 1,
    },
    crowdDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      marginTop: space.md + 2,
    },
    directionsButton: {
      flex: 1.2,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
    },
    detailsButton: {
      flex: 1,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs + 2,
    },
  })
