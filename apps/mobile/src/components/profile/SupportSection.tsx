import { Linking } from 'react-native'
import { useAccountStrings } from '@/i18n/account'
import { whatsappUrl } from '@/lib/contact'
import { SUPPORT_WHATSAPP } from '@/lib/support'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'


/** المساعدة: WhatsApp support, the one real channel (hidden when no number is set). */
export function SupportSection() {
  const s = useAccountStrings().support
  if (!SUPPORT_WHATSAPP) return null
  return (
    <ProfileGroup title={s.title}>
      <NavRow
        icon="logo-whatsapp"
        title={s.whatsapp}
        subtitle={s.whatsappNote}
        external
        onPress={() => void Linking.openURL(whatsappUrl(SUPPORT_WHATSAPP)).catch(() => undefined)}
      />
    </ProfileGroup>
  )
}
