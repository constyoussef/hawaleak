import { Pressable } from 'react-native'
import Constants from 'expo-constants'
import { AppText, EmptyState, Screen } from '@/components/ui'
import { useTheme } from '@/theme'
import { JS_BUILD, versionLabel } from '@/lib/appVersion'
import { useDevSession } from '@/store/useDevSession'

export default function AccountScreen() {
  const { colors } = useTheme()
  const setSignedIn = useDevSession((s) => s.setSignedIn)
  return (
    <Screen>
      <EmptyState icon="person-circle-outline" title="بيانات حسابك" />
      {__DEV__ ? (
        <Pressable accessibilityRole="link" onPress={() => setSignedIn(false)}>
          <AppText variant="label" center style={{ color: colors.brandText }}>
            رجوع لتسجيل الدخول (تطوير)
          </AppText>
        </Pressable>
      ) : null}
      <AppText variant="caption" tone="ink3" center testID="version-footer">
        {versionLabel(Constants.expoConfig?.version, JS_BUILD)}
      </AppText>
    </Screen>
  )
}
