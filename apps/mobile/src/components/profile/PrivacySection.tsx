import { useEffect } from 'react'
import { Linking } from 'react-native'
import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { useAreas } from '@/hooks/useArea'
import { useAreaStore } from '@/store/useAreaStore'
import { useLocationStore } from '@/store/useLocationStore'
import { useUsageStore } from '@/store/useUsageStore'
import { AppearancePicker } from './AppearancePicker'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'

/**
 * «الإعدادات»: appearance, my area, location permission and usage-data sharing,
 * each with its current value at the end of the row.
 */
export function PrivacySection() {
  const account = useAccountStrings()
  const s = account.privacy
  const router = useRouter()
  const slug = useAreaStore((st) => st.slug)
  const usageOn = useUsageStore((st) => st.enabled)
  const locationStatus = useLocationStore((st) => st.status)
  const areas = useAreas()
  const area = slug ? areas.data?.find((a) => a.slug === slug) : undefined

  // Reads the permission only (never prompts); a no-op once home has done it.
  useEffect(() => {
    void useLocationStore.getState().init()
  }, [])

  const locationValue =
    locationStatus === 'granted'
      ? account.settings.locationOn
      : locationStatus === 'denied'
        ? account.settings.locationOff
        : account.settings.locationAsk

  return (
    <ProfileGroup title={account.settings.title}>
      <AppearancePicker />
      <NavRow icon="map-outline" title={s.area} value={area?.nameAr ?? s.areaNone} onPress={() => router.push('/areas')} />
      <NavRow
        icon="navigate-outline"
        title={s.location}
        value={locationValue}
        external
        onPress={() => void Linking.openSettings().catch(() => undefined)}
      />
      <NavRow
        icon="analytics-outline"
        title={s.usageTitle}
        value={usageOn ? s.usageOn : s.usageOff}
        onPress={() => router.push('/privacy/usage')}
      />
    </ProfileGroup>
  )
}
