import { useState } from "react"
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface MapFilterBarProps {
  onFilterPress?: () => void
  onSelectFilter?: (filterKey: string) => void
}

export const MapFilterBar: React.FC<MapFilterBarProps> = ({
  onFilterPress,
  onSelectFilter,
}) => {
  const [activeFilters, setActiveFilters] = useState<Record<string, boolean>>({
    openNow: true,
  })

  const toggleFilter = (key: string) => {
    setActiveFilters((prev) => {
      const updated = { ...prev, [key]: !prev[key] }
      if (onSelectFilter) onSelectFilter(key)
      return updated
    })
  }

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {/* Main Filter CTA Button (Right in RTL) */}
        <TouchableOpacity
          style={styles.mainFilterButton}
          onPress={onFilterPress}
          activeOpacity={0.85}
        >
          <Ionicons name="options-outline" size={18} color="#1A1D2E" />
          <Text style={styles.mainFilterText}>فلتر</Text>
        </TouchableOpacity>

        {/* Quick Filter Pill: Open Now */}
        <TouchableOpacity
          style={[
            styles.filterPill,
            activeFilters.openNow && styles.activeFilterPill,
          ]}
          onPress={() => toggleFilter("openNow")}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.filterText,
              activeFilters.openNow && styles.activeFilterText,
            ]}
          >
            مفتوح الآن
          </Text>
        </TouchableOpacity>

        {/* Quick Filter Pill: Distance */}
        <TouchableOpacity
          style={[
            styles.filterPill,
            activeFilters.distance && styles.activeFilterPill,
          ]}
          onPress={() => toggleFilter("distance")}
          activeOpacity={0.8}
        >
          <Ionicons
            name="chevron-down-outline"
            size={14}
            color={activeFilters.distance ? "#FFA7A1" : "#9CA3AF"}
          />
          <Text
            style={[
              styles.filterText,
              activeFilters.distance && styles.activeFilterText,
            ]}
          >
            المسافة
          </Text>
        </TouchableOpacity>

        {/* Quick Filter Pill: Rating */}
        <TouchableOpacity
          style={[
            styles.filterPill,
            activeFilters.rating && styles.activeFilterPill,
          ]}
          onPress={() => toggleFilter("rating")}
          activeOpacity={0.8}
        >
          <Ionicons
            name="chevron-down-outline"
            size={14}
            color={activeFilters.rating ? "#FFA7A1" : "#9CA3AF"}
          />
          <Text
            style={[
              styles.filterText,
              activeFilters.rating && styles.activeFilterText,
            ]}
          >
            التقييم
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    height: 44,
    zIndex: 25,
    marginBottom: 4,
  },
  scrollContainer: {
    flexDirection: "row-reverse",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 8,
  },
  mainFilterButton: {
    flexDirection: "row-reverse",
    alignItems: "center",
    backgroundColor: "#FFA7A1",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    shadowColor: "#FFA7A1",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  mainFilterText: {
    color: "#1A1D2E",
    fontSize: 13,
    fontWeight: "700",
    fontFamily: "Cairo",
  },
  filterPill: {
    flexDirection: "row-reverse",
    alignItems: "center",
    backgroundColor: "rgba(22, 26, 42, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 4,
  },
  activeFilterPill: {
    backgroundColor: "rgba(255, 167, 161, 0.18)",
    borderColor: "rgba(255, 167, 161, 0.4)",
  },
  filterText: {
    color: "#D1D5DB",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Cairo",
  },
  activeFilterText: {
    color: "#FFA7A1",
    fontWeight: "700",
  },
})
