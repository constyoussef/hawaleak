import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { MapPlace } from "./mockMapPlaces"

interface MapPlaceCardProps {
  place: MapPlace
  onPressDirections?: (place: MapPlace) => void
  onPressDetails?: (place: MapPlace) => void
  onToggleBookmark?: (place: MapPlace) => void
}

export const MapPlaceCard: React.FC<MapPlaceCardProps> = ({
  place,
  onPressDirections,
  onPressDetails,
  onToggleBookmark,
}) => {
  const getCrowdColor = (status: string) => {
    switch (status) {
      case "LOW":
        return "#22C55E" // Green
      case "MODERATE":
        return "#F59E0B" // Amber
      case "HIGH":
        return "#EF4444" // Red
      default:
        return "#22C55E"
    }
  }

  return (
    <View style={styles.cardContainer}>
      {/* Top Drag Indicator Dash */}
      <View style={styles.dragHandleContainer}>
        <View style={styles.dragHandle} />
      </View>

      {/* Main Place Info Content Row (RTL) */}
      <View style={styles.contentRow}>
        {/* Left Side (RTL End): Venue Image Thumbnail */}
        <Image
          source={{ uri: place.image }}
          style={styles.thumbnail}
          resizeMode="cover"
        />

        {/* Center: Details & Metadata Column */}
        <View style={styles.infoColumn}>
          <Text style={styles.placeTitle}>{place.name}</Text>
          <Text style={styles.subtitle}>
            {place.category} • {place.district} • {place.distance}
          </Text>

          {/* Crowd Status & Rating Meta Row */}
          <View style={styles.metaRow}>
            {/* Rating */}
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={14} color="#FFC107" />
              <Text style={styles.ratingText}>{place.rating}</Text>
              <Text style={styles.reviewsText}>({place.reviewCount} تقييم)</Text>
            </View>

            {/* Crowd Indicator */}
            <View style={styles.crowdBadge}>
              <View
                style={[
                  styles.crowdDot,
                  { backgroundColor: getCrowdColor(place.crowdStatus) },
                ]}
              />
              <Text
                style={[
                  styles.crowdText,
                  { color: getCrowdColor(place.crowdStatus) },
                ]}
              >
                {place.crowdLabel}
              </Text>
            </View>
          </View>
        </View>

        {/* Right Side (RTL Start): Bookmark Button */}
        <TouchableOpacity
          style={styles.bookmarkButton}
          onPress={() => onToggleBookmark?.(place)}
          activeOpacity={0.8}
        >
          <Ionicons
            name={place.isSaved ? "bookmark" : "bookmark-outline"}
            size={20}
            color={place.isSaved ? "#FFA7A1" : "#FFFFFF"}
          />
        </TouchableOpacity>
      </View>

      {/* Bottom Action CTAs Row (RTL) */}
      <View style={styles.actionRow}>
        {/* Directions CTA Button (Right in RTL) */}
        <TouchableOpacity
          style={styles.directionsButton}
          onPress={() => onPressDirections?.(place)}
          activeOpacity={0.85}
        >
          <Ionicons name="navigate-outline" size={20} color="#1A1D2E" />
          <Text style={styles.directionsText}>الاتجاهات</Text>
        </TouchableOpacity>

        {/* Details Secondary Button (Left in RTL) */}
        <TouchableOpacity
          style={styles.detailsButton}
          onPress={() => onPressDetails?.(place)}
          activeOpacity={0.8}
        >
          <Ionicons name="information-circle-outline" size={20} color="#FFFFFF" />
          <Text style={styles.detailsText}>التفاصيل</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  cardContainer: {
    position: "absolute",
    bottom: 85, // Positioned right above bottom tab bar
    left: 14,
    right: 14,
    backgroundColor: "rgba(22, 26, 42, 0.95)",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    zIndex: 40,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 20,
  },
  dragHandleContainer: {
    alignItems: "center",
    marginBottom: 12,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.3)",
  },
  contentRow: {
    flexDirection: "row-reverse",
    alignItems: "flex-start",
    gap: 12,
  },
  thumbnail: {
    width: 82,
    height: 82,
    borderRadius: 18,
    backgroundColor: "#2D3247",
  },
  infoColumn: {
    flex: 1,
    alignItems: "flex-end",
    gap: 4,
  },
  placeTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "right",
    fontFamily: "Cairo",
  },
  subtitle: {
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "500",
    textAlign: "right",
    fontFamily: "Cairo",
  },
  metaRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  ratingBadge: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 3,
  },
  ratingText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    fontFamily: "Cairo",
  },
  reviewsText: {
    color: "#9CA3AF",
    fontSize: 12,
    fontFamily: "Cairo",
  },
  crowdBadge: {
    flexDirection: "row-reverse",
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
    backgroundColor: "rgba(38, 43, 64, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  directionsButton: {
    flex: 1.2,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#FFA7A1",
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#FFA7A1",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
  },
  directionsText: {
    color: "#1A1D2E",
    fontSize: 14,
    fontWeight: "800",
    fontFamily: "Cairo",
  },
  detailsButton: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(38, 43, 64, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  detailsText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Cairo",
  },
})
