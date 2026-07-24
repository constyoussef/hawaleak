import React from "react"
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

export const HeaderBar: React.FC = () => {
  return (
    <View style={styles.container}>
      {/* User Profile & Greeting (Right in RTL) */}
      <View style={styles.userSection}>
        <Image
          source={{
            uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          }}
          style={styles.avatar}
        />
        <View style={styles.userTextContainer}>
          <Text style={styles.greetingText}>مرحباً بك</Text>
          <Text style={styles.userNameText}>أحمد علي</Text>
        </View>
      </View>

      {/* Brand Logo (Center) */}
      <Text style={styles.logoText}>حواليك</Text>

      {/* Notification Icon (Left in RTL) */}
      <TouchableOpacity style={styles.iconBtn} activeOpacity={0.7}>
        <Ionicons name="notifications-outline" size={22} color="#B4232A" />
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
    paddingVertical: 12,
    backgroundColor: "rgba(26, 28, 46, 0.6)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
  },
  userSection: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#B4232A",
  },
  userTextContainer: {
    alignItems: "flex-end",
  },
  greetingText: {
    color: "#9CA3AF",
    fontSize: 11,
    fontWeight: "500",
  },
  userNameText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  logoText: {
    color: "#B4232A",
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: 1,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    justifyContent: "center",
    alignItems: "center",
  },
})
