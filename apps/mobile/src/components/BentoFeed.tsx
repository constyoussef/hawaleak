import React from "react"
import { View, Text, StyleSheet, ImageBackground, Image, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import type { PublicPlace } from "@hawaleak/types"
import { MEDIA, useTheme, useThemedStyles, type Theme } from "@/theme"
import { useReels } from "@/hooks/useReels"
import { useTrendingPlaces } from "@/hooks/usePlaces"
import { displayName, placeTypeLabel } from "@/lib/format"

/** Bento grid: a reel, a popular place and a featured (most-saved) place. */
export const BentoFeed: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const reels = useReels()
  const trending = useTrendingPlaces({ limit: 3 })

  const reel = reels.data?.pages[0]?.items[0]
  const [featured, popular] = trending.data ?? []
  // Nothing to show yet (loading, offline or empty): the sections above carry the states.
  if (!reel && !featured) return null

  const open = (p: PublicPlace) => router.push(`/place/${p.id}`)

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>استكشف من حولك</Text>

      {/* 2-Column Top Section */}
      <View style={styles.gridRow}>
        {/* Reel Card */}
        {reel && (
          <TouchableOpacity style={styles.verticalCard} activeOpacity={0.88} onPress={() => router.push("/reels")}>
            <ImageBackground
              source={reel.coverImage ? { uri: reel.coverImage } : undefined}
              style={styles.cardBg}
              imageStyle={styles.cardImageStyle}
            >
              <View style={styles.cardOverlay}>
                <View />
                <View style={styles.reelFooter}>
                  <View style={styles.reelBadge}>
                    <Ionicons name="film-outline" size={14} color={MEDIA.ink} />
                    <Text style={styles.reelBadgeText}>Reels</Text>
                  </View>
                  <Text style={styles.reelTitle} numberOfLines={2}>
                    {displayName(reel)}
                  </Text>
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>
        )}

        {/* Popular Place Card */}
        {popular && (
          <TouchableOpacity style={styles.verticalCard} activeOpacity={0.88} onPress={() => open(popular)}>
            <ImageBackground
              source={popular.coverImage ? { uri: popular.coverImage } : undefined}
              style={styles.cardBg}
              imageStyle={styles.cardImageStyle}
            >
              <View style={styles.cardOverlay}>
                <View />
                <View style={styles.placeFooter}>
                  <Text style={styles.placeTitle} numberOfLines={2}>
                    {displayName(popular)}
                  </Text>
                  <View style={styles.ratingRow}>
                    <Ionicons name="star" size={12} color={MEDIA.star} />
                    <Text style={styles.placeRatingText}>{popular.rating.toFixed(1)}</Text>
                  </View>
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>
        )}
      </View>

      {/* Wide Featured Card: the most saved place */}
      {featured && (
        <TouchableOpacity style={styles.wideCard} activeOpacity={0.88} onPress={() => open(featured)}>
          {featured.coverImage && <Image source={{ uri: featured.coverImage }} style={styles.wideImage} />}

          <View style={styles.wideContent}>
            <View style={styles.featuredTag}>
              <Text style={styles.featuredTagText}>مميز</Text>
            </View>

            <Text style={styles.wideTitle} numberOfLines={1}>
              {displayName(featured)}
            </Text>
            <Text style={styles.wideSub} numberOfLines={1}>
              {[placeTypeLabel(featured.type), featured.district].filter(Boolean).join(" • ")}
            </Text>

            <View style={styles.wideFooter}>
              <View style={styles.badgeChoice}>
                <Ionicons name="ribbon" size={14} color={colors.star} />
                <Text style={styles.badgeChoiceText}>الأكثر حفظاً</Text>
              </View>
              <Ionicons name="chevron-back" size={16} color={colors.ink3} />
            </View>
          </View>
        </TouchableOpacity>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      marginVertical: 12,
      paddingHorizontal: 16,
    },
    sectionTitle: {
      color: t.colors.ink,
      fontSize: 20,
      fontWeight: "800",
      textAlign: "right",
      marginBottom: 12,
    },
    gridRow: {
      flexDirection: "row", // System RTL 2 columns
      justifyContent: "space-between",
      gap: 12,
      marginBottom: 12,
    },
    verticalCard: {
      flex: 1,
      height: 240,
      borderRadius: 20,
      overflow: "hidden",
    },
    cardBg: {
      width: "100%",
      height: "100%",
    },
    cardImageStyle: {
      borderRadius: 20,
    },
    cardOverlay: {
      flex: 1,
      backgroundColor: MEDIA.dim,
      padding: 12,
      justifyContent: "space-between",
    },
    creatorAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: MEDIA.ink,
      alignSelf: "flex-end",
    },
    reelFooter: {
      alignItems: "flex-end",
      gap: 4,
    },
    reelBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    reelBadgeText: {
      color: MEDIA.ink,
      fontSize: 12,
      fontWeight: "700",
    },
    reelTitle: {
      color: MEDIA.ink,
      fontSize: 14,
      fontWeight: "800",
      textAlign: "right",
    },
    placeFooter: {
      alignItems: "flex-end",
      gap: 2,
    },
    placeTitle: {
      color: MEDIA.ink,
      fontSize: 15,
      fontWeight: "800",
      textAlign: "right",
    },
    ratingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    placeRatingText: {
      color: MEDIA.ink3,
      fontSize: 12,
      fontWeight: "700",
    },
    wideCard: {
      flexDirection: "row", // System RTL
      backgroundColor: t.colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      height: 125,
      overflow: "hidden",
    },
    wideImage: {
      width: 120,
      height: "100%",
    },
    wideContent: {
      flex: 1,
      padding: 12,
      justifyContent: "space-between",
      alignItems: "flex-end",
    },
    featuredTag: {
      backgroundColor: t.colors.brand,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 8,
    },
    featuredTagText: {
      color: t.colors.onBrand,
      fontSize: 10,
      fontWeight: "700",
    },
    wideTitle: {
      color: t.colors.ink,
      fontSize: 16,
      fontWeight: "800",
      textAlign: "right",
    },
    wideSub: {
      color: t.colors.ink2,
      fontSize: 11,
      textAlign: "right",
    },
    wideFooter: {
      width: "100%",
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    badgeChoice: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    badgeChoiceText: {
      color: t.colors.star,
      fontSize: 11,
      fontWeight: "800",
    },
  })
