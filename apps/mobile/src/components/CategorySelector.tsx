import React from "react"
import { ScrollView, TouchableOpacity, Text, StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass, GlassGroup } from "@/components/glass"
import { PlaceType } from "@hawaleak/types"
import { useTheme, useThemedStyles, type Theme } from "@/theme"
import { useDiscoverStore } from "@/store/useDiscoverStore"

interface Category {
  type: PlaceType
  title: string
  icon: string
}

/** UI config: one chip per place type; selecting filters the home feed. */
const CATEGORIES: Category[] = [
  { type: PlaceType.RESTAURANT, title: "مطاعم", icon: "restaurant-outline" },
  { type: PlaceType.CAFE, title: "كافيهات", icon: "cafe-outline" },
  { type: PlaceType.PHARMACY, title: "صيدليات", icon: "medical-outline" },
  { type: PlaceType.CLINIC, title: "عيادات", icon: "heart-outline" },
  { type: PlaceType.BARBERSHOP, title: "حلاقة", icon: "cut-outline" },
  { type: PlaceType.GYM, title: "جيم", icon: "barbell-outline" },
]

export const CategorySelector: React.FC = () => {
  const selected = useDiscoverStore((st) => st.type)
  const toggleType = useDiscoverStore((st) => st.toggleType)
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.wrapper}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <GlassGroup spacing={14} style={styles.row}>
          {CATEGORIES.map((cat) => {
            const isSelected = selected === cat.type
            return (
              <TouchableOpacity
                key={cat.type}
                style={styles.itemContainer}
                onPress={() => toggleType(cat.type)}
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
