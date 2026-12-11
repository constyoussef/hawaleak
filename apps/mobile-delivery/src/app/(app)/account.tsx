import Constants from 'expo-constants'
import { AppText, Button, Screen, Surface } from '@/components/ui'
import { JS_BUILD, versionLabel } from '@/lib/appVersion'
import { logout } from '@/lib/auth'
import { STR } from '@/lib/strings'
import { useRiderStore } from '@/store/useRiderStore'
import { space } from '@/theme'

export default function AccountScreen() {
  const name = useRiderStore((s) => s.profile?.displayName)
  return (
    <Screen>
      <Surface style={{ gap: space.xs }}>
        <AppText variant="caption" tone="ink3">
          {STR.riderName}
        </AppText>
        <AppText variant="headline">{name ?? '—'}</AppText>
      </Surface>
      <Button label={STR.signOut} variant="secondary" onPress={() => void logout()} />
      <AppText variant="caption" tone="ink3" center testID="version-footer">
        {versionLabel(Constants.expoConfig?.version, JS_BUILD)}
      </AppText>
    </Screen>
  )
}
