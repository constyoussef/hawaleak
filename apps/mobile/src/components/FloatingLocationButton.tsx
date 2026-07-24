import React from "react"
import { TouchableOpacity, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"

export const FloatingLocationButton: React.FC = () => {
  return (
    <TouchableOpacity style={styles.fab} activeOpacity={0.85}>
      <Ionicons name="location" size={26} color="#FFFFFF" />
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    bottom: 24,
    left: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#B4232A",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#B4232A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 99,
  },
})
