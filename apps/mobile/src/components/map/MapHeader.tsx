import { StyleSheet, View } from 'react-native'
import { IconButton, SearchField } from '@/components/ui'
import { space, useThemedStyles, type Theme } from '@/theme'

interface MapHeaderProps {
  /** Opens the search screen (the map has no search of its own). */
  onSearchPress: () => void
  /** Shown only when there is a position to fly to. */
  onRecenter?: () => void
}

/** Floating top bar of the map: search pill and "my location". */
export function MapHeader({ onSearchPress, onRecenter }: MapHeaderProps) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.container}>
      <SearchField
        placeholder="دوا، أكل، دكتور…"
        accessibilityLabel="ابحث"
        onPress={onSearchPress}
        style={styles.search}
      />
      {onRecenter ? (
        <IconButton
          icon="locate"
          accessibilityLabel="مكاني"
          onPress={onRecenter}
          size={48}
          style={styles.raised}
        />
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.sm,
    },
    search: { flex: 1 },
    raised: t.elevation.raised,
  })
