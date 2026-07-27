import React from "react"
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"

export interface PlaceHeaderProps {
  hasVideo?: boolean
  isMuted?: boolean
  onSoundToggle?: () => void
}

export const PlaceHeader: React.FC<PlaceHeaderProps> = ({
  hasVideo,
  isMuted = true,
  onSoundToggle,
}) => {
  const router = useRouter()

  return (
    <View style={styles.container}>
      {/* Right (RTL): User profile avatar */}
      <TouchableOpacity activeOpacity={0.8} onPress={() => router.push("/profile")}>
        <Image
          source={{
            uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          }}
          style={styles.avatar}
        />
      </TouchableOpacity>

      {/* Center: Brand Logo */}
      <Text style={styles.logoText}>حواليك</Text>

      {/* Left (RTL): Action buttons container for Notification & Sound toggle */}
      <View style={styles.leftActions}>
        {hasVideo && onSoundToggle && (
          <TouchableOpacity style={styles.iconBtn} onPress={onSoundToggle} activeOpacity={0.7}>
            <Ionicons
              name={isMuted ? "volume-mute-outline" : "volume-high-outline"}
              size={20}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.iconBtn} activeOpacity={0.7}>
          <Ionicons name="notifications-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row", // System RTL layout
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    zIndex: 20,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#FFB3AE",
  },
  logoText: {
    color: "#FFB3AE",
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: 1,
  },
  leftActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
})
