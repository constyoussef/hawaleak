import { Linking } from 'react-native'
import { useRouter } from 'expo-router'
import { account } from '@/i18n/account'
import { useAreas } from '@/hooks/useArea'
import { useAreaStore } from '@/store/useAreaStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'
import { UsageToggle } from './UsageToggle'

const s = account.privacy

/**
 * الخصوصية والأمان: usage-data switch, the device location permission (the
 * OS owns it, so the row opens Settings) and the chosen area (a separate,
 * in-app choice). Password, sessions and account deletion have no flow yet.
 */
export function PrivacySection() {
  const router = useRouter()
  const slug = useAreaStore((st) => st.slug)
  const areas = useAreas()
  const area = slug ? areas.data?.find((a) => a.slug === slug) : undefined

  return (
    <ProfileGroup title={s.title}>
      <UsageToggle />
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
