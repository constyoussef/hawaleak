import React, { useState } from "react"
import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

export const FloatingActionsOverlay: React.FC = () => {
  const [isLiked, setIsLiked] = useState(false)
  const [isSaved, setIsSaved] = useState(false)

  return (
    <View style={styles.container}>
      {/* Like Action */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => setIsLiked(!isLiked)}
        activeOpacity={0.8}
      >
        <Ionicons
          name={isLiked ? "heart" : "heart-outline"}
          size={26}
          color={isLiked ? "#FF5A5F" : "#FFFFFF"}
        />
        <Text style={styles.actionLabel}>إعجاب</Text>
      </TouchableOpacity>

      {/* Save Action */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => setIsSaved(!isSaved)}
        activeOpacity={0.8}
      >
        <Ionicons
          name={isSaved ? "bookmark" : "bookmark-outline"}
          size={26}
          color={isSaved ? "#FFB3AE" : "#FFFFFF"}
        />
        <Text style={styles.actionLabel}>حفظ</Text>
      </TouchableOpacity>

      {/* Share Action */}
      <TouchableOpacity style={styles.actionBtn} activeOpacity={0.8}>
        <Ionicons name="share-social-outline" size={26} color="#FFFFFF" />
        <Text style={styles.actionLabel}>مشاركة</Text>
      </TouchableOpacity>

      {/* Map Action */}
      <TouchableOpacity style={styles.actionBtn} activeOpacity={0.8}>
        <Ionicons name="map-outline" size={26} color="#FFFFFF" />
        <Text style={styles.actionLabel}>الخريطة</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16, // Moved to the LEFT side as requested
    bottom: 180, // Elevated above bottom navigation bar
    alignItems: "center",
    gap: 16,
    zIndex: 30,
  },
  actionBtn: {
    alignItems: "center",
    gap: 4,
  },
  actionLabel: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
})
