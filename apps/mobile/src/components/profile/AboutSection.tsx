import { Linking } from 'react-native'
import { ListRow, ListSection } from '@/components/ui'
import { whatsappUrl } from '@/lib/contact'
import { ABOUT_URL, PRIVACY_URL, SUPPORT_WHATSAPP } from '@/lib/support'
import { ProfileGroup } from './ProfileGroup'

const open = (url: string) => Linking.openURL(url).catch(() => undefined)

/** "عن التطبيق": privacy policy, about page, and WhatsApp support (hidden when no number is set). */
export function AboutSection() {
  return (
    <ProfileGroup icon="information-circle-outline" title="عن التطبيق">
      <ListSection>
        <ListRow icon="shield-checkmark-outline" title="سياسة الخصوصية" chevron onPress={() => open(PRIVACY_URL)} />
        <ListRow icon="heart-outline" title="عن حواليك" chevron onPress={() => open(ABOUT_URL)} />
        {SUPPORT_WHATSAPP ? (
          <ListRow
            icon="logo-whatsapp"
            title="تواصل معنا على واتساب"
            chevron
            onPress={() => open(whatsappUrl(SUPPORT_WHATSAPP))}
          />
        ) : null}
      </ListSection>
    </ProfileGroup>
  )
}
