import { View, StyleSheet } from 'react-native'
import { AppText, SegmentedControl, type SegmentOption } from '@/components/ui'
import { useAccountStrings } from '@/i18n/account'
import { space } from '@/theme'
import { ProfileGroup } from './ProfileGroup'
import { RowIcon } from './RowIcon'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'


/** Preferences: System / Light / Dark, applied at once and remembered (useThemeStore). */
export function AppearancePicker() {
  const s = useAccountStrings().prefs
  const OPTIONS: readonly SegmentOption<ThemePreference>[] = [
  { value: 'system', label: s.system, icon: 'phone-portrait-outline' },
  { value: 'light', label: s.light, icon: 'sunny-outline' },
  { value: 'dark', label: s.dark, icon: 'moon-outline' },
  ]
  const preference = useThemeStore((st) => st.preference)
  const setPreference = useThemeStore((st) => st.setPreference)

  return (
    <ProfileGroup title={s.title}>
      <View style={styles.body}>
        <View style={styles.head}>
          <RowIcon name="color-palette-outline" />
          <View style={styles.texts}>
            <AppText variant="headline">{s.appearance}</AppText>
            <AppText variant="caption" color="ink2">
              {s.appearanceNote}
            </AppText>
          </View>
        </View>
        <SegmentedControl options={OPTIONS} value={preference} onChange={setPreference} />
      </View>
    </ProfileGroup>
  )
}

const styles = StyleSheet.create({
  body: { gap: space.md, padding: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  texts: { flex: 1, gap: space.hair },
})
