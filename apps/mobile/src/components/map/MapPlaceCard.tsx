import { View, Text, Image, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass } from "@/components/glass"
import { crowdColor, useTheme, useThemedStyles, type Theme } from "@/theme"
import type { PublicPlace } from "@hawaleak/types"
import { useSavedStore } from "@/store/useSavedStore"
import { crowdLabel, displayName, formatDistance, placeTypeLabel } from "@/lib/format"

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
    .join(" • ")

  return (
    // Thick glass: it carries paragraphs of text over a busy map.
    <Glass level="thick" radius={28} style={styles.cardContainer}>
      <View style={styles.inner}>
        {/* Top Drag Indicator Dash */}
        <View style={styles.dragHandleContainer}>
          <View style={styles.dragHandle} />
        </View>

        {/* Main Place Info Content Row (RTL) */}
        <View style={styles.contentRow}>
          {/* Left Side (RTL End): Venue Image Thumbnail */}
          <Image source={place.coverImage ? { uri: place.coverImage } : undefined} style={styles.thumbnail} resizeMode="cover" />

          {/* Center: Details & Metadata Column */}
          <View style={styles.infoColumn}>
            <Text style={styles.placeTitle} numberOfLines={1}>
              {displayName(place)}
            </Text>
            <Text style={styles.subtitle}>{subtitle}</Text>

            {/* Crowd Status & Rating Meta Row */}
            <View style={styles.metaRow}>
              <View style={styles.ratingBadge}>
                <Ionicons name="star" size={14} color={colors.star} />
                <Text style={styles.ratingText}>{place.rating.toFixed(1)}</Text>
              </View>

              <View style={styles.crowdBadge}>
                <View style={[styles.crowdDot, { backgroundColor: crowd }]} />
                <Text style={[styles.crowdText, { color: crowd }]}>{crowdLabel(place.crowdStatus)}</Text>
              </View>
            </View>
          </View>

          {/* Right Side (RTL Start): Bookmark Button — flat inside glass */}
          <TouchableOpacity
            style={styles.bookmarkButton}
            onPress={() => onToggleBookmark?.(place)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={isSaved ? "bookmark" : "bookmark-outline"}
              size={20}
              color={isSaved ? colors.accent : colors.ink}
            />
          </TouchableOpacity>
        </View>

        {/* Bottom Action CTAs Row (RTL) */}
        <View style={styles.actionRow}>
          {/* Directions — primary, solid brand */}
          <TouchableOpacity
            style={styles.directionsButton}
            onPress={() => onPressDirections?.(place)}
            activeOpacity={0.85}
          >
            <Ionicons name="navigate-outline" size={20} color={colors.onBrand} />
            <Text style={styles.directionsText}>الاتجاهات</Text>
          </TouchableOpacity>

          {/* Details — secondary */}
          <TouchableOpacity
            style={styles.detailsButton}
            onPress={() => onPressDetails?.(place)}
            activeOpacity={0.8}
          >
            <Ionicons name="information-circle-outline" size={20} color={colors.ink} />
            <Text style={styles.detailsText}>التفاصيل</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Glass>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    cardContainer: {
      marginHorizontal: 14,
      marginBottom: 12,
    },
    inner: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 16,
    },
    dragHandleContainer: {
      alignItems: "center",
      marginBottom: 12,
    },
    dragHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: t.colors.ink3,
      opacity: 0.5,
    },
    contentRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
    },
    thumbnail: {
      width: 82,
      height: 82,
      borderRadius: 18,
      backgroundColor: t.colors.surface2,
    },
    infoColumn: {
      flex: 1,
      alignItems: "flex-end",
      gap: 4,
    },
    placeTitle: {
      color: t.colors.ink,
      fontSize: 18,
      fontWeight: "800",
      textAlign: "right",
      fontFamily: "Cairo",
    },
    subtitle: {
      color: t.colors.ink2,
      fontSize: 12,
      fontWeight: "500",
      textAlign: "right",
      fontFamily: "Cairo",
    },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 4,
    },
    ratingBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
    },
    ratingText: {
      color: t.colors.ink,
      fontSize: 13,
      fontWeight: "700",
      fontFamily: "Cairo",
    },
    reviewsText: {
      color: t.colors.ink2,
      fontSize: 12,
      fontFamily: "Cairo",
    },
    crowdBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    crowdDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    crowdText: {
      fontSize: 12,
      fontWeight: "700",
      fontFamily: "Cairo",
    },
    bookmarkButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: t.colors.surface2,
      alignItems: "center",
      justifyContent: "center",
    },
    actionRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 14,
    },
    directionsButton: {
      flex: 1.2,
      height: 46,
      borderRadius: 23,
      backgroundColor: t.colors.brand,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    directionsText: {
      color: t.colors.onBrand,
      fontSize: 14,
      fontWeight: "800",
      fontFamily: "Cairo",
    },
    detailsButton: {
      flex: 1,
      height: 46,
      borderRadius: 23,
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    detailsText: {
      color: t.colors.ink,
      fontSize: 14,
      fontWeight: "700",
      fontFamily: "Cairo",
    },
  })
