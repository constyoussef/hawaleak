import React, { useState } from "react"
import {
  ScrollView,
  TouchableOpacity,
  Text,
  StyleSheet,
  View,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface Category {
  id: string
  title: string
  icon: string
}

const CATEGORIES: Category[] = [
  { id: "restaurants", title: "مطاعم", icon: "restaurant-outline" },
  { id: "cafes", title: "كافيهات", icon: "cafe-outline" },
  { id: "pharmacies", title: "صيدليات", icon: "medical-outline" },
  { id: "clinics", title: "عيادات", icon: "heart-outline" },
  { id: "barbers", title: "حلاقة", icon: "cut-outline" },
]

export const CategorySelector: React.FC = () => {
  const [selectedId, setSelectedId] = useState("cafes")

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {CATEGORIES.map((cat) => {
          const isSelected = selectedId === cat.id
          return (
            <TouchableOpacity
              key={cat.id}
              style={styles.itemContainer}
              onPress={() => setSelectedId(cat.id)}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.iconBox,
                  isSelected && styles.selectedIconBox,
                ]}
              >
                <Ionicons
                  name={cat.icon as any}
                  size={26}
                  color={isSelected ? "#B4232A" : "#9CA3AF"}
                />
              </View>
              <Text
                style={[
                  styles.label,
                  isSelected && styles.selectedLabel,
                ]}
              >
                {cat.title}
              </Text>
            </TouchableOpacity>
          )
        })}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: 8,
  },
  scrollContent: {
    flexDirection: "row-reverse", // RTL order
    paddingHorizontal: 16,
    gap: 14,
  },
  itemContainer: {
    alignItems: "center",
    gap: 6,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "rgba(26, 28, 46, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  selectedIconBox: {
    backgroundColor: "rgba(180, 35, 42, 0.15)",
    borderColor: "#B4232A",
  },
  label: {
    color: "#9CA3AF",
    fontSize: 13,
    fontWeight: "600",
  },
  selectedLabel: {
    color: "#B4232A",
    fontWeight: "800",
  },
})
