import { ScrollView, StyleSheet } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { PlaceCategory } from '@hawaleak/types'
import { Chip, isIconName } from '@/components/ui'
import { useMapStrings } from '@/i18n/map'
import { space, useThemedStyles, type Theme } from '@/theme'
import type { MapFilters } from './mapFeatures'

interface MapFilterBarProps {
  filters: MapFilters
  onChange: (next: MapFilters) => void
  /** Categories that have at least one place on the map, in admin order. */
  categories: PlaceCategory[]
  /** Floating over the map: chips get the card shadow to read on tiles. */
  floating?: boolean
}

/** "Open now" plus one chip per category (single choice; tap again to clear). */
export function MapFilterBar({
  filters,
  onChange,
  categories,
  floating = false,
}: MapFilterBarProps) {
  const styles = useThemedStyles(makeStyles)
  const { locale } = useLocale()
  const s = useMapStrings()
  const chipStyle = floating ? styles.raised : undefined

  return (
    <ScrollView
      testID="map-filter-bar"
      style={styles.bar}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      <Chip
        label={s.openNowChip}
        selected={filters.openNow}
        style={chipStyle}
        onPress={() => onChange({ ...filters, openNow: !filters.openNow })}
      />
      {categories.map((c) => (
        <Chip
          key={c.slug}
          label={locale === 'en' ? c.pluralEn || c.pluralAr : c.pluralAr}
          icon={isIconName(c.icon) ? c.icon : undefined}
          selected={filters.category === c.slug}
          style={chipStyle}
          onPress={() =>
            onChange({
              ...filters,
              category: filters.category === c.slug ? null : c.slug,
            })
          }
        />
      ))}
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    // A horizontal ScrollView defaults to flexGrow: 1; in the list fallback's
    // column that made it claim the free height as an empty gap above the list.
    bar: { flexGrow: 0 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.xs,
    },
    raised: t.elevation.card,
  })
