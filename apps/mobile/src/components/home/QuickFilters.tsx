import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Chip } from '@/components/ui'
import { useHomeStrings } from '@/i18n/home'
import { filterHref } from '@/lib/homeSections'
import { space } from '@/theme'

/** Three small pills; each opens the search list already filtered that way. */
export function QuickFilters() {
  const s = useHomeStrings()
  const router = useRouter()
  return (
    <View
      testID="home-quick-filters"
      accessibilityLabel={s.filters.label}
      style={styles.row}
    >
      <Chip
        label={s.filters.openNow}
        icon="time-outline"
        onPress={() => router.push(filterHref('openNow'))}
      />
      <Chip
        label={s.filters.delivers}
        icon="bicycle-outline"
        onPress={() => router.push(filterHref('delivery'))}
      />
      <Chip
        label={s.filters.open24h}
        icon="contrast-outline"
        onPress={() => router.push(filterHref('open24h'))}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
