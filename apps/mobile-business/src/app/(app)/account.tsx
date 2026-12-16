import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { Pressable, ScrollView, View } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText, Button, Surface } from '@/components/ui'
import { currentVersionLabel } from '@/lib/appVersion'
import { BusinessProfile } from '@/components/profile/BusinessProfile'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { roleLabel } from '@/lib/roles'
import { logout } from '@/lib/auth'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'داكن' },
]

export default function Account() {
  const clearance = useTabBarClearance()
  const { colors } = useTheme()
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: clearance, gap: space.lg }}>
      <ScreenHeader title="حساب نشاطك" subtitle={current ? roleLabel(current.role) : undefined} icon="person-circle" />

      <View style={{ paddingHorizontal: space.lg, gap: space.lg }}>
      {current ? <BusinessProfile current={current} /> : null}

      <Surface style={{ gap: space.md }}>
        <AppText variant="sectionHeading">المظهر</AppText>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {OPTIONS.map((o) => {
            const selected = preference === o.value
            return (
              <Pressable
                key={o.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setPreference(o.value)}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: space.md,
                  borderRadius: radius.md,
                  minHeight: 48,
                  justifyContent: 'center',
                  backgroundColor: selected ? colors.brand : colors.surface2,
                }}
              >
                <AppText
                  variant="label"
                  style={{ color: selected ? colors.onBrand : colors.ink }}
                >
                  {o.label}
                </AppText>
              </Pressable>
            )
          })}
        </View>
      </Surface>

      <Button
        label="تسجيل الخروج"
        variant="secondary"
        onPress={() => void logout()}
      />

      <AppText variant="caption" tone="ink3" center>
        {currentVersionLabel()}
      </AppText>
      </View>
    </ScrollView>
  )
}
