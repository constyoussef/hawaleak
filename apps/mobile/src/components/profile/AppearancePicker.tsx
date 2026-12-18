import { useState } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { ListRow, Sheet } from '@/components/ui'
import { useAccountStrings } from '@/i18n/account'
import { useTheme } from '@/theme'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'
import { NavRow } from './NavRow'

/**
 * «المظهر» row with the current mode at its end; a tap opens a small sheet to
 * choose System / Light / Dark (useThemeStore, applied at once and remembered).
 */
export function AppearancePicker() {
  const s = useAccountStrings().prefs
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const preference = useThemeStore((st) => st.preference)
  const setPreference = useThemeStore((st) => st.setPreference)
  const options: readonly { value: ThemePreference; label: string }[] = [
    { value: 'system', label: s.system },
    { value: 'light', label: s.light },
    { value: 'dark', label: s.dark },
  ]
  const current = options.find((o) => o.value === preference)?.label

  return (
    <>
      <NavRow icon="color-palette-outline" title={s.appearance} value={current} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={s.appearance}>
        {options.map((o) => (
          <ListRow
            key={o.value}
            compact
            title={o.label}
            accessibilityLabel={o.label}
            trailing={
              o.value === preference ? <Ionicons name="checkmark" size={20} color={colors.brandText} /> : undefined
            }
            onPress={() => {
              setPreference(o.value)
              setOpen(false)
            }}
          />
        ))}
      </Sheet>
    </>
  )
}
