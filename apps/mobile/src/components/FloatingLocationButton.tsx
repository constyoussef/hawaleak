import React from "react"
import { TouchableOpacity, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

/** Primary action: solid brand, never glass. Render inside <BottomOverlay>. */
export const FloatingLocationButton: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <TouchableOpacity style={styles.fab} activeOpacity={0.85}>
      <Ionicons name="location" size={26} color={colors.onBrand} />
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fab: {
      alignSelf: "flex-end", // left edge in RTL
      marginEnd: 20,
      marginBottom: 16,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: t.colors.brand,
      justifyContent: "center",
      alignItems: "center",
      shadowColor: t.colors.brand,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.45,
      shadowRadius: 10,
      elevation: 8,
    },
  })
