import { Linking } from 'react-native'
import { useAccountStrings } from '@/i18n/account'
import { whatsappUrl } from '@/lib/contact'
import { ABOUT_URL, PRIVACY_URL, SUPPORT_WHATSAPP } from '@/lib/support'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'

const open = (url: string) => Linking.openURL(url).catch(() => undefined)

/** «المساعدة»: WhatsApp support (hidden when no number is set), about, privacy policy. */
export function HelpSection() {
  const account = useAccountStrings()
  const s = account.support
  return (
    <ProfileGroup title={s.title}>
      {SUPPORT_WHATSAPP ? (
        <NavRow
          icon="logo-whatsapp"
          title={s.whatsapp}
          external
          onPress={() => void open(whatsappUrl(SUPPORT_WHATSAPP))}
        />
      ) : null}
      <NavRow icon="heart-outline" title={account.about.aboutApp} external onPress={() => void open(ABOUT_URL)} />
      <NavRow
        icon="shield-checkmark-outline"
        title={account.about.privacyPolicy}
        external
        onPress={() => void open(PRIVACY_URL)}
      />
    </ProfileGroup>
  )
}
