import { View } from 'react-native'
import Constants from 'expo-constants'
import { AppText, Button, Screen, Surface } from '@/components/ui'
import { JS_BUILD, versionLabel } from '@/lib/appVersion'
import { logout } from '@/lib/auth'
import { STR } from '@/lib/strings'
import { useRiderStore } from '@/store/useRiderStore'
import { space, useTheme } from '@/theme'

export default function AccountScreen() {
  const { colors } = useTheme()
  const name = useRiderStore((s) => s.profile?.displayName)
  return (
    <Screen
      footer={
        <>
          <Button label={STR.signOut} variant="secondary" onPress={() => void logout()} />
          <AppText variant="caption" tone="ink2" center testID="version-footer">
            {versionLabel(Constants.expoConfig?.version, JS_BUILD)}
          </AppText>
        </>
      }
    >
      <AppText variant="heading" accessibilityRole="header">
        {STR.accountTitle}
      </AppText>
      <Surface style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.brand,
          }}
        >
          <AppText variant="heading" tone="onBrand">
            {(name ?? '').trim().charAt(0) || '—'}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="bodySmall" tone="ink2">
            {STR.riderName}
          </AppText>
          <AppText variant="sectionHeading">{name ?? '—'}</AppText>
        </View>
      </Surface>
    </Screen>
  )
}
