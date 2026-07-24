import React from "react"
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"

export const PlaceHeader: React.FC = () => {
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

      {/* Left (RTL): Notification Bell */}
      <TouchableOpacity style={styles.iconBtn} activeOpacity={0.7}>
        <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row-reverse", // RTL layout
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
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
})
