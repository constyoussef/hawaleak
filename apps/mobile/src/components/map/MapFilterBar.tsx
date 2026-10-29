import { useState } from 'react'
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText, Chip } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

interface MapFilterBarProps {
  onFilterPress?: () => void
  onSelectFilter?: (filterKey: string) => void
}

const QUICK_FILTERS = [
  { key: 'openNow', label: 'مفتوح الآن', dropdown: false },
  { key: 'distance', label: 'المسافة', dropdown: true },
  { key: 'rating', label: 'التقييم', dropdown: true },
]

export const MapFilterBar: React.FC<MapFilterBarProps> = ({
  onFilterPress,
  onSelectFilter,
}) => {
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
        <View style={styles.row}>
          {/* Main Filter CTA Button (Right in RTL) — primary, so solid brand */}
          <TouchableOpacity
            style={styles.mainFilterButton}
            onPress={onFilterPress}
            activeOpacity={0.85}
          >
            <Ionicons name="options-outline" size={18} color={colors.onBrand} />
            <AppText variant="label" color="onBrand">
              فلتر
            </AppText>
          </TouchableOpacity>

          {QUICK_FILTERS.map(({ key, label, dropdown }) => {
            const active = !!activeFilters[key]
            return (
              <Chip
                key={key}
                label={label}
                selected={active}
                icon={dropdown ? 'chevron-down-outline' : undefined}
                onPress={() => toggleFilter(key)}
              />
            )
          })}
        </View>
      </ScrollView>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrapper: {
      height: 44,
      marginBottom: space.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      gap: space.sm,
    },
    mainFilterButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.colors.brand,
      minHeight: 44,
      paddingHorizontal: space.lg,
      borderRadius: radius.pill,
      gap: space.xs + 2,
      ...t.elevation.card,
    },
  })
