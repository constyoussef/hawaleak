import React from "react"
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface TrendingPlace {
  id: string
  title: string
  image: string
  rating: number
  location: string
  crowdText: string
  crowdColor: string
  openHours: string
  badge?: string
}

const TRENDING_PLACES: TrendingPlace[] = [
  {
    id: "sukoon",
    title: "كافيه سكون",
    image:
      "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80",
    rating: 4.8,
    location: "المعادي، القاهرة • 250 م",
    crowdText: "غير مزدحم",
    crowdColor: "#4CAF50",
    openHours: "مفتوح حتى 12:00 ص",
    badge: "جديد",
  },
  {
    id: "fithub",
    title: "جيم فيت هب",
    image:
      "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=600&q=80",
    rating: 4.5,
    location: "القاهرة الجديدة • 1.2 كم",
    crowdText: "ازدحام متوسط",
    crowdColor: "#FFC107",
    openHours: "مفتوح الآن",
  },
]

export const TrendingSection: React.FC = () => {
  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>الأكثر رواجاً الآن</Text>
        <TouchableOpacity style={styles.viewAllBtn}>
          <Text style={styles.viewAllText}>عرض الكل</Text>
          <Ionicons name="chevron-back" size={14} color="#B4232A" />
        </TouchableOpacity>
      </View>

      {/* Horizontal Carousel */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.carouselContent}
      >
        {TRENDING_PLACES.map((place) => (
          <TouchableOpacity
            key={place.id}
            style={styles.card}
            activeOpacity={0.9}
          >
            {/* Top Image Container */}
            <View style={styles.imageBox}>
              <Image source={{ uri: place.image }} style={styles.cardImage} />

              {/* Badge "جديد" */}
              {place.badge && (
                <View style={styles.newBadge}>
                  <Text style={styles.newBadgeText}>{place.badge}</Text>
                </View>
              )}

              {/* Favorite Heart Button */}
              <TouchableOpacity style={styles.favBtn} activeOpacity={0.8}>
                <Ionicons name="heart" size={18} color="#FF5A5F" />
              </TouchableOpacity>
            </View>

            {/* Card Content */}
            <View style={styles.cardInfo}>
              <View style={styles.titleRow}>
                <Text style={styles.cardTitle}>{place.title}</Text>
                <View style={styles.ratingBox}>
                  <Ionicons name="star" size={14} color="#FFC107" />
                  <Text style={styles.ratingText}>{place.rating}</Text>
                </View>
              </View>

              {/* Location */}
              <View style={styles.locationRow}>
                <Ionicons name="location-outline" size={14} color="#9CA3AF" />
                <Text style={styles.locationText}>{place.location}</Text>
              </View>

              {/* Crowd & Hours Status */}
              <View style={styles.statusRow}>
                <View style={styles.crowdIndicator}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: place.crowdColor },
                    ]}
                  />
                  <Text
                    style={[styles.crowdText, { color: place.crowdColor }]}
                  >
                    {place.crowdText}
                  </Text>
                </View>
                <Text style={styles.dotSeparator}>•</Text>
                <Text style={styles.openHoursText}>{place.openHours}</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 12,
  },
  headerRow: {
    flexDirection: "row-reverse", // RTL
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
  },
  viewAllBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  viewAllText: {
    color: "#B4232A",
    fontSize: 13,
    fontWeight: "700",
  },
  carouselContent: {
    flexDirection: "row-reverse", // RTL horizontal scroll
    paddingHorizontal: 16,
    gap: 14,
  },
  card: {
    width: 290,
    borderRadius: 20,
    backgroundColor: "rgba(26, 28, 46, 0.6)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    overflow: "hidden",
  },
  imageBox: {
    height: 160,
    width: "100%",
    position: "relative",
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  newBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "#B4232A",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  newBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  favBtn: {
    position: "absolute",
    top: 12,
    left: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  cardInfo: {
    padding: 14,
    gap: 6,
  },
  titleRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },
  ratingBox: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  locationRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  locationText: {
    color: "#9CA3AF",
    fontSize: 12,
  },
  statusRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  crowdIndicator: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  crowdText: {
    fontSize: 12,
    fontWeight: "700",
  },
  dotSeparator: {
    color: "#9CA3AF",
    fontSize: 12,
  },
  openHoursText: {
    color: "#9CA3AF",
    fontSize: 12,
  },
})
