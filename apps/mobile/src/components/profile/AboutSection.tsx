import { Linking } from 'react-native'
import { account } from '@/i18n/account'
import { ABOUT_URL, PRIVACY_URL } from '@/lib/support'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'

const s = account.about
const open = (url: string) => Linking.openURL(url).catch(() => undefined)

/** عن التطبيق: about page and the one privacy-policy entry. (No terms page exists on the site yet.) */
export function AboutSection() {
  return (
    <ProfileGroup title={s.title}>
      <NavRow icon="heart-outline" title={s.aboutApp} external onPress={() => void open(ABOUT_URL)} />
      <NavRow
        icon="shield-checkmark-outline"
        title={s.privacyPolicy}
        external
        onPress={() => void open(PRIVACY_URL)}
      />
    </ProfileGroup>
  )
}
