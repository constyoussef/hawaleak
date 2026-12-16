import { StyleSheet, View } from 'react-native'
import { SearchField } from '@/components/ui'
import { useMapStrings } from '@/i18n/map'
import { space } from '@/theme'

interface MapHeaderProps {
  /** Opens the search screen (the map has no search of its own). */
  onSearchPress: () => void
}

/**
 * Floating top bar of the map: the search pill (surface, card shadow). The
 * recenter button is a separate floating control near the bottom of the map.
 */
export function MapHeader({ onSearchPress }: MapHeaderProps) {
  const s = useMapStrings()
  return (
    <View style={styles.container}>
      <SearchField
        placeholder={s.searchPlaceholder}
        accessibilityLabel={s.searchLabel}
        onPress={onSearchPress}
        style={styles.search}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
  search: { minHeight: 52 },
})
