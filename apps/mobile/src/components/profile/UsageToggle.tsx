import { Linking } from 'react-native'
import { useAccountStrings } from '@/i18n/account'
import { setUsageEnabled } from '@/lib/usage'
import { useAuthStore } from '@/store/useAuthStore'
import { useUsageStore } from '@/store/useUsageStore'
import { InfoNote } from './InfoNote'
import { NavRow } from './NavRow'
import { ToggleRow } from './ToggleRow'

export const PRIVACY_USAGE_URL = 'https://hawaleak.com/ar/privacy#usage'


/**
 * "مشاركة بيانات الاستخدام" (ADR-049): the switch keeps its existing behaviour
 * (setUsageEnabled: off stops sending and deletes the install ID), with a plain
 * account of what is collected and a link to the full privacy page.
 */
export function UsageToggle() {
  const s = useAccountStrings().privacy
  const enabled = useUsageStore((st) => st.enabled)
  const signedIn = useAuthStore((st) => !!st.token)
  const details = signedIn ? `${s.usageDetails}\n${s.usageSignedIn}` : s.usageDetails
  return (
    <>
      <ToggleRow
        icon="analytics-outline"
        title={s.usageTitle}
        subtitle={s.usageNote}
        value={enabled}
        onChange={setUsageEnabled}
      />
      <InfoNote title={s.usageDetailsTitle} text={details} />
      <NavRow
        icon="document-text-outline"
        title={s.usageLearnMore}
        external
        onPress={() => Linking.openURL(PRIVACY_USAGE_URL).catch(() => undefined)}
      />
    </>
  )
}
