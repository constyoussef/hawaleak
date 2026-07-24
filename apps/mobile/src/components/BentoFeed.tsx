import React from "react"
import {
  View,
  Text,
  StyleSheet,
  ImageBackground,
  Image,
  TouchableOpacity,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"

export const BentoFeed: React.FC = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>استكشف من حولك</Text>

      {/* 2-Column Top Section */}
      <View style={styles.gridRow}>
        {/* Reel Card */}
        <TouchableOpacity style={styles.verticalCard} activeOpacity={0.88}>
          <ImageBackground
            source={{
              uri: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=500&q=80",
            }}
            style={styles.cardBg}
            imageStyle={styles.cardImageStyle}
          >
            <View style={styles.cardOverlay}>
              {/* Creator Avatar Top Left */}
              <Image
                source={{
                  uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
                }}
                style={styles.creatorAvatar}
              />

              {/* Bottom Reel Title */}
              <View style={styles.reelFooter}>
                <View style={styles.reelBadge}>
                  <Ionicons name="film-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.reelBadgeText}>Reels</Text>
                </View>
                <Text style={styles.reelTitle}>أجواء الصباح في سكون</Text>
              </View>
            </View>
          </ImageBackground>
        </TouchableOpacity>

        {/* Place Card: Library */}
        <TouchableOpacity style={styles.verticalCard} activeOpacity={0.88}>
          <ImageBackground
            source={{
              uri: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=500&q=80",
            }}
            style={styles.cardBg}
            imageStyle={styles.cardImageStyle}
          >
            <View style={styles.cardOverlay}>
              <View />
              <View style={styles.placeFooter}>
                <Text style={styles.placeTitle}>مكتبة المعادي</Text>
                <View style={styles.ratingRow}>
                  <Ionicons name="star" size={12} color="#FFC107" />
                  <Text style={styles.placeRatingText}>4.9</Text>
                </View>
              </View>
            </View>
          </ImageBackground>
        </TouchableOpacity>
      </View>

      {/* Wide Horizontal Feature Card */}
      <TouchableOpacity style={styles.wideCard} activeOpacity={0.88}>
        {/* Right Image (RTL) */}
        <Image
          source={{
            uri: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=500&q=80",
          }}
          style={styles.wideImage}
        />

        {/* Left Content (RTL) */}
        <View style={styles.wideContent}>
          <View style={styles.featuredTag}>
            <Text style={styles.featuredTagText}>مميز</Text>
          </View>

          <Text style={styles.wideTitle}>مطعم بيت الشامي</Text>
          <Text style={styles.wideSub}>
            أفضل المشويات اللبنانية في قلب القاهرة
          </Text>

          <View style={styles.wideFooter}>
            <View style={styles.badgeChoice}>
              <Ionicons name="ribbon" size={14} color="#FFC107" />
              <Text style={styles.badgeChoiceText}>اختيار المستخدمين</Text>
            </View>
            <Ionicons name="chevron-back" size={16} color="#9CA3AF" />
          </View>
        </View>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 12,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
    textAlign: "right",
    marginBottom: 12,
  },
  gridRow: {
    flexDirection: "row-reverse", // RTL 2 columns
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
    backgroundColor: "rgba(0, 0, 0, 0.42)",
    padding: 12,
    justifyContent: "space-between",
  },
  creatorAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    alignSelf: "flex-end",
  },
  reelFooter: {
    alignItems: "flex-end",
    gap: 4,
  },
  reelBadge: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  reelBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  reelTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
    textAlign: "right",
  },
  placeFooter: {
    alignItems: "flex-end",
    gap: 2,
  },
  placeTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    textAlign: "right",
  },
  ratingRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  placeRatingText: {
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "700",
  },
  wideCard: {
    flexDirection: "row-reverse", // RTL
    backgroundColor: "rgba(26, 28, 46, 0.6)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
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
    backgroundColor: "rgba(180, 35, 42, 0.8)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  featuredTagText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  wideTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    textAlign: "right",
  },
  wideSub: {
    color: "#9CA3AF",
    fontSize: 11,
    textAlign: "right",
  },
  wideFooter: {
    width: "100%",
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
  },
  badgeChoice: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  badgeChoiceText: {
    color: "#FFC107",
    fontSize: 11,
    fontWeight: "800",
  },
})
