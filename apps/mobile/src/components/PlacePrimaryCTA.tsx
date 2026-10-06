import React from "react"
import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass } from "@/components/glass"
import { DARK, MEDIA } from "@/theme"

interface PlacePrimaryCTAProps {
  onGoNow?: () => void
  onInfoPress?: () => void
}

/** Bottom action row over media. Laid out by the parent's footer. */
export const PlacePrimaryCTA: React.FC<PlacePrimaryCTAProps> = ({ onGoNow, onInfoPress }) => {
  return (
    <View style={styles.container}>
      {/* Primary CTA — solid brand, never glass (RTL order - Right) */}
      <TouchableOpacity style={styles.primaryBtn} onPress={onGoNow} activeOpacity={0.88}>
        <Ionicons name="navigate-circle-outline" size={24} color={DARK.colors.onBrand} />
        <Text style={styles.primaryBtnText}>اذهب الآن</Text>
      </TouchableOpacity>

      {/* Info Button (RTL order - Left), only when there's something to show */}
      {onInfoPress && (
        <TouchableOpacity onPress={onInfoPress} activeOpacity={0.8}>
          <Glass level="thin" interactive forceScheme="dark" radius={26} style={styles.infoBtn}>
            <Ionicons name="information-circle-outline" size={24} color={MEDIA.ink} />
          </Glass>
        </TouchableOpacity>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row", // System RTL
    alignItems: "center",
    gap: 12,
  },
  primaryBtn: {
    flex: 1,
    height: 52,
    backgroundColor: DARK.colors.brand,
    borderRadius: 26,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: DARK.colors.brand,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 6,
  },
  primaryBtnText: {
    color: DARK.colors.onBrand,
    fontSize: 17,
    fontWeight: "900",
  },
  infoBtn: {
    width: 52,
    height: 52,
    justifyContent: "center",
    alignItems: "center",
  },
})
