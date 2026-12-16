import { Linking } from 'react-native'
import { useRouter } from 'expo-router'
import { account } from '@/i18n/account'
import { useAreas } from '@/hooks/useArea'
import { useAreaStore } from '@/store/useAreaStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'
import { useUsageStore } from '@/store/useUsageStore'

const s = account.privacy

/**
 * الخصوصية والأمان: usage-data row (opens its own screen), the device location permission (the
 * OS owns it, so the row opens Settings) and the chosen area (a separate,
 * in-app choice). Password, sessions and account deletion have no flow yet.
 */
export function PrivacySection() {
  const router = useRouter()
  const slug = useAreaStore((st) => st.slug)
  const usageOn = useUsageStore((st) => st.enabled)
  const areas = useAreas()
  const area = slug ? areas.data?.find((a) => a.slug === slug) : undefined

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
    </ProfileGroup>
  )
}
