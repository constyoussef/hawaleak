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
import { MEDIA, crowdColor, useTheme, useThemedStyles, type Theme } from "@/theme"

interface TrendingPlace {
  id: string
  title: string
  image: string
  rating: number
  location: string
  crowdText: string
  crowd: "LOW" | "MODERATE" | "HIGH"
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
    crowd: "LOW",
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
    crowd: "MODERATE",
    openHours: "مفتوح الآن",
  },
]

export const TrendingSection: React.FC = () => {
  const theme = useTheme()
  const { colors } = theme
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>الأكثر رواجاً الآن</Text>
        <TouchableOpacity style={styles.viewAllBtn}>
          <Text style={styles.viewAllText}>عرض الكل</Text>
          <Ionicons name="chevron-back" size={14} color={colors.accent} />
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
                <Ionicons name="heart" size={18} color={MEDIA.heart} />
              </TouchableOpacity>
            </View>

            {/* Card Content */}
            <View style={styles.cardInfo}>
              <View style={styles.titleRow}>
                <Text style={styles.cardTitle}>{place.title}</Text>
                <View style={styles.ratingBox}>
                  <Ionicons name="star" size={14} color={colors.star} />
                  <Text style={styles.ratingText}>{place.rating}</Text>
                </View>
              </View>

              {/* Location */}
              <View style={styles.locationRow}>
                <Ionicons name="location-outline" size={14} color={colors.ink2} />
                <Text style={styles.locationText}>{place.location}</Text>
              </View>

              {/* Crowd & Hours Status */}
              <View style={styles.statusRow}>
                <View style={styles.crowdIndicator}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: crowdColor(theme, place.crowd) },
                    ]}
                  />
                  <Text
                    style={[styles.crowdText, { color: crowdColor(theme, place.crowd) }]}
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

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      marginVertical: 12,
    },
    headerRow: {
      flexDirection: "row", // System RTL
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    sectionTitle: {
      color: t.colors.ink,
      fontSize: 20,
      fontWeight: "800",
    },
    viewAllBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    viewAllText: {
      color: t.colors.accent,
      fontSize: 13,
      fontWeight: "700",
    },
    carouselContent: {
      flexDirection: "row", // System RTL horizontal scroll
      paddingHorizontal: 16,
      gap: 14,
    },
    card: {
      width: 290,
      borderRadius: 20,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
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
      backgroundColor: t.colors.brand,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 12,
    },
    newBadgeText: {
      color: t.colors.onBrand,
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
      backgroundColor: MEDIA.chip,
      justifyContent: "center",
      alignItems: "center",
    },
    cardInfo: {
      padding: 14,
      gap: 6,
    },
    titleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    cardTitle: {
      color: t.colors.ink,
      fontSize: 17,
      fontWeight: "800",
    },
    ratingBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    ratingText: {
      color: t.colors.ink,
      fontSize: 13,
      fontWeight: "700",
    },
    locationRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    locationText: {
      color: t.colors.ink2,
      fontSize: 12,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 4,
    },
    crowdIndicator: {
      flexDirection: "row",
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
      color: t.colors.ink3,
      fontSize: 12,
    },
    openHoursText: {
      color: t.colors.ink2,
      fontSize: 12,
    },
  })
