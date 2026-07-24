import React from "react"
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ImageBackground,
  View,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { MoodOption } from "../../store/useMoodStore"

interface MoodCardProps {
  item: MoodOption
  isSelected: boolean
  onPress: () => void
}

export const MoodCard: React.FC<MoodCardProps> = ({
  item,
  isSelected,
  onPress,
}) => {
  return (
    <TouchableOpacity
      style={[styles.cardContainer, isSelected && styles.selectedCard]}
      onPress={onPress}
      activeOpacity={0.88}
    >
      <ImageBackground
        source={{ uri: item.bgImage }}
        style={styles.bgImage}
        imageStyle={styles.imageStyle}
      >
        <View style={styles.overlay}>
          {/* Optional Top Badge Tag (e.g. "مقترح") */}
          {item.badge ? (
            <View style={styles.badgeTag}>
              <Text style={styles.badgeText}>{item.badge}</Text>
            </View>
          ) : (
            <View />
          )}

          {/* Center Circular Icon Badge */}
          <View
            style={[
              styles.iconCircle,
              isSelected ? styles.selectedIconCircle : styles.defaultIconCircle,
            ]}
          >
            <Ionicons
              name={item.iconName as any}
              size={22}
              color={isSelected ? "#1A1A1A" : "#FFFFFF"}
            />
          </View>

          {/* Bottom Title Text */}
          <View style={styles.titleContainer}>
            <Text style={styles.titleText}>{item.title}</Text>
          </View>
        </View>
      </ImageBackground>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  cardContainer: {
    width: "48%",
    height: 160,
    borderRadius: 22,
    overflow: "hidden",
    marginBottom: 14,
    borderWidth: 2,
    borderColor: "transparent",
  },
  selectedCard: {
    borderColor: "#F87171",
    shadowColor: "#F87171",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  bgImage: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  imageStyle: {
    borderRadius: 20,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.48)",
    padding: 12,
    justifyContent: "space-between",
  },
  badgeTag: {
    alignSelf: "flex-start",
    backgroundColor: "#F87171",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-end",
  },
  defaultIconCircle: {
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  selectedIconCircle: {
    backgroundColor: "#FCA5A5",
  },
  titleContainer: {
    alignItems: "flex-end",
  },
  titleText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "right",
    textShadowColor: "rgba(0, 0, 0, 0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
})
