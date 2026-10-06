import React from "react"
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import { Glass, GlassGroup } from "@/components/glass"
import { DARK, MEDIA } from "@/theme"

export interface PlaceHeaderProps {
  hasVideo?: boolean
  isMuted?: boolean
  onSoundToggle?: () => void
  /** Show a back button (the place screen has no native header). */
  showBack?: boolean
}

/** Header over full-screen media — always dark glass, whatever the theme. */
export const PlaceHeader: React.FC<PlaceHeaderProps> = ({
  hasVideo,
  isMuted = true,
  onSoundToggle,
  showBack,
}) => {
  const router = useRouter()

  return (
    <View style={styles.container}>
      {/* Right (RTL): back button or user profile avatar */}
      {showBack ? (
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.back()}>
          <Glass level="thin" interactive forceScheme="dark" radius={20} style={styles.iconBtn}>
            <Ionicons name="chevron-forward" size={22} color={MEDIA.ink} />
          </Glass>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.push("/profile")}>
          <Image
            source={{
              uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            }}
            style={styles.avatar}
          />
        </TouchableOpacity>
      )}

      {/* Center: Brand Logo */}
      <Text style={styles.logoText}>حواليك</Text>

      {/* Left (RTL): Action buttons for Notification & Sound toggle */}
      <GlassGroup spacing={8} style={styles.leftActions}>
        {hasVideo && onSoundToggle && (
          <TouchableOpacity onPress={onSoundToggle} activeOpacity={0.7}>
            <Glass level="thin" interactive forceScheme="dark" radius={20} style={styles.iconBtn}>
              <Ionicons
                name={isMuted ? "volume-mute-outline" : "volume-high-outline"}
                size={20}
                color={MEDIA.ink}
              />
            </Glass>
          </TouchableOpacity>
        )}
        <TouchableOpacity activeOpacity={0.7}>
          <Glass level="thin" interactive forceScheme="dark" radius={20} style={styles.iconBtn}>
            <Ionicons name="notifications-outline" size={20} color={MEDIA.ink} />
          </Glass>
        </TouchableOpacity>
      </GlassGroup>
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
    borderColor: DARK.colors.accent,
  },
  logoText: {
    color: DARK.colors.accent,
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
    justifyContent: "center",
    alignItems: "center",
  },
})
