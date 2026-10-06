import React from "react"
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import { MEDIA, crowdColor, useTheme, useThemedStyles, type Theme } from "@/theme"
import { useTrendingPlaces } from "@/hooks/usePlaces"
import { useSavePlace } from "@/hooks/usePlaceActions"
import { useDiscoverStore } from "@/store/useDiscoverStore"
import { useSavedStore } from "@/store/useSavedStore"
import { crowdLabel, displayName, placeTypeLabel } from "@/lib/format"
import { EmptyState, ErrorState, SkeletonRow } from "@/components/states/ListStates"

/** "Trending now": most saved/liked places. */
export const TrendingSection: React.FC = () => {
  const theme = useTheme()
  const { colors } = theme
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const type = useDiscoverStore((s) => s.type)
  const { data: places = [], isLoading, isError, refetch } = useTrendingPlaces({ type, limit: 8 })
  const saved = useSavedStore((s) => s.saved)
  const save = useSavePlace()

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>الأكثر رواجاً الآن</Text>
      </View>

      {isLoading ? (
        <SkeletonRow count={2} itemStyle={{ width: 290, height: 250 }} />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : places.length === 0 ? (
        <EmptyState message="لا توجد أماكن رائجة بعد" icon="flame-outline" />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carouselContent}>
          {places.map((place) => {
            const isSaved = !!saved[place.id]
            const crowd = crowdColor(theme, place.crowdStatus)
            return (
              <TouchableOpacity
                key={place.id}
                style={styles.card}
                activeOpacity={0.9}
                onPress={() => router.push(`/place/${place.id}`)}
              >
                {/* Top Image Container */}
                <View style={styles.imageBox}>
                  {place.coverImage && <Image source={{ uri: place.coverImage }} style={styles.cardImage} />}

                  {/* Type badge */}
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>{placeTypeLabel(place.type)}</Text>
                  </View>

                  {/* Save Button */}
                  <TouchableOpacity
                    style={styles.favBtn}
                    activeOpacity={0.8}
                    onPress={() => save.mutate({ id: place.id, on: !isSaved })}
                  >
                    <Ionicons name={isSaved ? "heart" : "heart-outline"} size={18} color={MEDIA.heart} />
                  </TouchableOpacity>
                </View>

                {/* Card Content */}
                <View style={styles.cardInfo}>
                  <View style={styles.titleRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {displayName(place)}
                    </Text>
                    <View style={styles.ratingBox}>
                      <Ionicons name="star" size={14} color={colors.star} />
                      <Text style={styles.ratingText}>{place.rating.toFixed(1)}</Text>
                    </View>
                  </View>

                  {/* Location */}
                  {place.district && (
                    <View style={styles.locationRow}>
                      <Ionicons name="location-outline" size={14} color={colors.ink2} />
                      <Text style={styles.locationText}>{place.district}</Text>
                    </View>
                  )}

                  {/* Crowd & Hours Status */}
                  <View style={styles.statusRow}>
                    <View style={styles.crowdIndicator}>
                      <View style={[styles.dot, { backgroundColor: crowd }]} />
                      <Text style={[styles.crowdText, { color: crowd }]}>{crowdLabel(place.crowdStatus)}</Text>
                    </View>
                    {place.openHours && (
                      <>
                        <Text style={styles.dotSeparator}>•</Text>
                        <Text style={styles.openHoursText} numberOfLines={1}>
                          {place.openHours}
                        </Text>
                      </>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      )}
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
