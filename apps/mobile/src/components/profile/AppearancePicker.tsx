import { StyleSheet, View } from 'react-native'
import { AppText, SegmentedControl, type SegmentOption } from '@/components/ui'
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
    <View style={styles.section}>
      <AppText variant="sectionHeading" accessibilityRole="header">
        المظهر
      </AppText>
      <SegmentedControl
        options={OPTIONS}
        value={preference}
        onChange={setPreference}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
})
