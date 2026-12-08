import { ScrollView, StyleSheet } from 'react-native'
import type { PlaceType } from '@hawaleak/types'
import { Chip } from '@/components/ui'
import { CATEGORY_META } from '@/lib/categories'
import { space, useThemedStyles, type Theme } from '@/theme'
import type { MapFilters } from './mapFeatures'

interface MapFilterBarProps {
  filters: MapFilters
  onChange: (next: MapFilters) => void
  /** Categories that have at least one place on the map, in tile order. */
  types: PlaceType[]
  /** Floating over the map: chips get the raised elevation to read on tiles. */
  floating?: boolean
}

/** "Open now" plus one chip per category (single choice; tap again to clear). */
export function MapFilterBar({
  filters,
  onChange,
  types,
  floating = false,
}: MapFilterBarProps) {
  const styles = useThemedStyles(makeStyles)
  const chipStyle = floating ? styles.raised : undefined

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      <Chip
        label="فاتح دلوقتي"
        selected={filters.openNow}
        style={chipStyle}
        onPress={() => onChange({ ...filters, openNow: !filters.openNow })}
      />
      {types.map((type) => (
        <Chip
          key={type}
          label={CATEGORY_META[type].label}
          icon={CATEGORY_META[type].icon}
          selected={filters.type === type}
          style={chipStyle}
          onPress={() =>
            onChange({ ...filters, type: filters.type === type ? null : type })
          }
        />
      ))}
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.xs,
    },
    raised: t.elevation.raised,
  })
