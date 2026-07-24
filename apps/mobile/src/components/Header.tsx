import React from "react"
import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

export const Header: React.FC = () => {
  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.iconBtn} activeOpacity={0.7}>
        <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
      </TouchableOpacity>

      <Text style={styles.logoText}>حواليك</Text>

      <TouchableOpacity style={styles.iconBtn} activeOpacity={0.7}>
        <Ionicons name="menu-outline" size={26} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  logoText: {
    color: "#F5F5DC",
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
