import { useState } from "react"
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass, GlassGroup } from "@/components/glass"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

interface MapFilterBarProps {
  onFilterPress?: () => void
  onSelectFilter?: (filterKey: string) => void
}

const QUICK_FILTERS = [
  { key: "openNow", label: "مفتوح الآن", dropdown: false },
  { key: "distance", label: "المسافة", dropdown: true },
  { key: "rating", label: "التقييم", dropdown: true },
]

export const MapFilterBar: React.FC<MapFilterBarProps> = ({ onFilterPress, onSelectFilter }) => {
  const [activeFilters, setActiveFilters] = useState<Record<string, boolean>>({
    openNow: true,
  })
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  const toggleFilter = (key: string) => {
    setActiveFilters((prev) => {
      const updated = { ...prev, [key]: !prev[key] }
      if (onSelectFilter) onSelectFilter(key)
      return updated
    })
  }

  return (
    <View style={styles.wrapper}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <GlassGroup spacing={8} style={styles.row}>
          {/* Main Filter CTA Button (Right in RTL) — primary, so solid brand */}
          <TouchableOpacity style={styles.mainFilterButton} onPress={onFilterPress} activeOpacity={0.85}>
            <Ionicons name="options-outline" size={18} color={colors.onBrand} />
            <Text style={styles.mainFilterText}>فلتر</Text>
          </TouchableOpacity>

          {QUICK_FILTERS.map(({ key, label, dropdown }) => {
            const active = !!activeFilters[key]
            return (
              <TouchableOpacity key={key} onPress={() => toggleFilter(key)} activeOpacity={0.8}>
                <Glass
                  level="thin"
                  interactive
                  radius={20}
                  style={[styles.filterPill, active && styles.activeFilterPill]}
                >
                  {dropdown && (
                    <Ionicons
                      name="chevron-down-outline"
                      size={14}
                      color={active ? colors.accent : colors.ink2}
                    />
                  )}
                  <Text style={[styles.filterText, active && styles.activeFilterText]}>{label}</Text>
                </Glass>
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
      height: 44,
      marginBottom: 4,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      gap: 8,
    },
    mainFilterButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: t.colors.brand,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      gap: 6,
      shadowColor: t.colors.brand,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 8,
      elevation: 6,
    },
    mainFilterText: {
      color: t.colors.onBrand,
      fontSize: 13,
      fontWeight: "700",
      fontFamily: "Cairo",
    },
    filterPill: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 8,
      gap: 4,
    },
    activeFilterPill: {
      borderWidth: 1,
      borderColor: t.colors.accent,
    },
    filterText: {
      color: t.colors.ink2,
      fontSize: 13,
      fontWeight: "600",
      fontFamily: "Cairo",
    },
    activeFilterText: {
      color: t.colors.accent,
      fontWeight: "700",
    },
  })
