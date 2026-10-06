import React, { useState } from "react"
import { ScrollView, TouchableOpacity, Text, StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass, GlassGroup } from "@/components/glass"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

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
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.wrapper}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <GlassGroup spacing={14} style={styles.row}>
          {CATEGORIES.map((cat) => {
            const isSelected = selectedId === cat.id
            return (
              <TouchableOpacity
                key={cat.id}
                style={styles.itemContainer}
                onPress={() => setSelectedId(cat.id)}
                activeOpacity={0.8}
              >
                <Glass
                  level="thin"
                  interactive
                  radius={20}
                  style={[styles.iconBox, isSelected && styles.selectedIconBox]}
                >
                  <Ionicons
                    name={cat.icon as any}
                    size={26}
                    color={isSelected ? colors.brand : colors.ink2}
                  />
                </Glass>
                <Text style={[styles.label, isSelected && styles.selectedLabel]}>
                  {cat.title}
                </Text>
              </TouchableOpacity>
            )
          })}
        </GlassGroup>
      </ScrollView>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrapper: {
      marginVertical: 8,
    },
    row: {
      flexDirection: "row", // System RTL order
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
      justifyContent: "center",
      alignItems: "center",
    },
    selectedIconBox: {
      borderWidth: 1.5,
      borderColor: t.colors.brand,
    },
    label: {
      color: t.colors.ink2,
      fontSize: 13,
      fontWeight: "600",
    },
    selectedLabel: {
      color: t.colors.accent,
      fontWeight: "800",
    },
  })
