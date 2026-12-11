import { SegmentedControl, type SegmentOption } from '@/components/ui'
import { ProfileGroup } from './ProfileGroup'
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
    <ProfileGroup icon="color-palette-outline" title="المظهر">
      <SegmentedControl
        options={OPTIONS}
        value={preference}
        onChange={setPreference}
      />
    </ProfileGroup>
  )
}
