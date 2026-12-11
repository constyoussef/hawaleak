import { Pressable, ScrollView, View } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText, Surface } from '@/components/ui'
import { currentVersionLabel } from '@/lib/appVersion'
import { useDevSession } from '@/store/useDevSession'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'داكن' },
]

export default function Account() {
  const { colors } = useTheme()
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)
  const setSignedIn = useDevSession((s) => s.setSignedIn)
  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        <AppText variant="heading">حساب نشاطك</AppText>
        <AppText variant="bodySmall" tone="ink2">
          بياناتك وإعدادات الحساب هتظهر هنا قريباً.
        </AppText>
      </View>

      <Surface style={{ gap: space.md }}>
        <AppText variant="headline">المظهر</AppText>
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

      {__DEV__ ? (
        <Pressable accessibilityRole="button" onPress={() => setSignedIn(false)}>
          <AppText variant="label" tone="brand" center>
            رجوع لتسجيل الدخول (تطوير)
          </AppText>
        </Pressable>
      ) : null}

      <AppText variant="caption" tone="ink3" center>
        {currentVersionLabel()}
      </AppText>
    </ScrollView>
  )
}
