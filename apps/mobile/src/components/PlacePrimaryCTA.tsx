import React from "react"
import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface PlacePrimaryCTAProps {
  onGoNow?: () => void
  onInfoPress?: () => void
}

export const PlacePrimaryCTA: React.FC<PlacePrimaryCTAProps> = ({ onGoNow, onInfoPress }) => {
  return (
    <View style={styles.container}>
      {/* Primary Coral CTA Button (RTL order - Right) */}
      <TouchableOpacity style={styles.primaryBtn} onPress={onGoNow} activeOpacity={0.88}>
        <Ionicons name="navigate-circle-outline" size={24} color="#181A2C" />
        <Text style={styles.primaryBtnText}>اذهب الآن</Text>
      </TouchableOpacity>

      {/* Info / Map Search Button (RTL order - Left) */}
      <TouchableOpacity style={styles.infoBtn} onPress={onInfoPress} activeOpacity={0.8}>
        <Ionicons name="information-circle-outline" size={24} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 100, // Positioned cleanly ABOVE the bottom tab navigation bar (~85px height)
    left: 16,
    right: 16,
    flexDirection: "row-reverse", // RTL
    alignItems: "center",
    gap: 12,
    zIndex: 35,
  },
  primaryBtn: {
    flex: 1,
    height: 52,
    backgroundColor: "#FFB3AE",
    borderRadius: 26,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#FFB3AE",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 6,
  },
  primaryBtnText: {
    color: "#181A2C",
    fontSize: 17,
    fontWeight: "900",
  },
  infoBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
    justifyContent: "center",
    alignItems: "center",
  },
})
