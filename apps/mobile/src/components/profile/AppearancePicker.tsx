import { StyleSheet, View } from 'react-native'
import { ListSection, SegmentedControl, type SegmentOption } from '@/components/ui'
import { space } from '@/theme'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'

const OPTIONS: readonly SegmentOption<ThemePreference>[] = [
  { value: 'system', label: 'النظام' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'غامق' },
]

/** System / Light / Dark switch. "System" follows the phone's setting. */
export function AppearancePicker() {
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)

  return (
    <ListSection header="المظهر">
      <View style={styles.row}>
        <SegmentedControl
          options={OPTIONS}
          value={preference}
          onChange={setPreference}
        />
      </View>
    </ListSection>
  )
}

const styles = StyleSheet.create({
  row: { padding: space.md },
})
