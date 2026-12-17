import { Linking } from 'react-native'
import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { useAreas } from '@/hooks/useArea'
import { useAreaStore } from '@/store/useAreaStore'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'
import { useUsageStore } from '@/store/useUsageStore'


/**
 * Privacy and security: usage-data row, device location permission, chosen
 * browsing area, and (for signed-in consumer/owner accounts) password change
 * and account deletion (ADR-062).
 */
export function PrivacySection() {
  const s = useAccountStrings().privacy
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  const slug = useAreaStore((st) => st.slug)
  const usageOn = useUsageStore((st) => st.enabled)
  const areas = useAreas()
  const area = slug ? areas.data?.find((a) => a.slug === slug) : undefined
  const showAccountSecurity = canClaim(user)

  return (
    <ProfileGroup title={s.title}>
      <NavRow
        icon="analytics-outline"
        title={s.usageTitle}
        value={usageOn ? s.usageOn : s.usageOff}
        onPress={() => router.push('/privacy/usage')}
      />
      <NavRow
        icon="navigate-outline"
        title={s.location}
        subtitle={s.locationNote}
        external
        onPress={() => void Linking.openSettings().catch(() => undefined)}
      />
      <NavRow
        icon="map-outline"
        title={s.area}
        subtitle={area ? undefined : s.areaNote}
        value={area?.nameAr ?? s.areaNone}
        onPress={() => router.push('/areas')}
      />
      {showAccountSecurity ? (
        <>
          <NavRow
            icon="key-outline"
            title={s.changePassword}
            onPress={() => router.push('/privacy/password')}
          />
          <NavRow
            icon="trash-outline"
            title={s.deleteAccount}
            destructive
            onPress={() => router.push('/privacy/delete-account')}
          />
        </>
      ) : null}
    </ProfileGroup>
  )
}
