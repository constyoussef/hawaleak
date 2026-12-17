import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import type { MyBusiness } from '@hawaleak/types'
import { useBusinessAccount } from '@/i18n/businessAccount'
import { radius, space, useTheme } from '@/theme'
import { AppText, Surface } from '@/components/ui'
import { phoneLabel } from '@/lib/account'
import { roleLabel } from '@/lib/roles'
import { nameOf } from '@/lib/team'

/**
 * The top of the tab: who is signed in (the phone, the only identity the API
 * gives; there is no profile name) and their role in the current business.
 */
export function ProfileHeader({
  phone,
  current,
}: {
  phone: string | null | undefined
  current: MyBusiness | null
}) {
  const { colors } = useTheme()
  const { locale } = useLocale()
  const ACCOUNT_TEXT = useBusinessAccount().text
  return (
    <Surface
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.brandSoft,
        }}
      >
        <Ionicons name="person" size={26} color={colors.brandText} />
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        <AppText
          variant="headline"
          numberOfLines={1}
          accessibilityRole="header"
        >
          {phoneLabel(phone, locale)}
        </AppText>
        {current ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
            }}
          >
            <View
              style={{
                backgroundColor: colors.brandSoft,
                borderRadius: radius.pill,
                paddingHorizontal: space.md,
                paddingVertical: 2,
              }}
            >
              <AppText variant="label" tone="brand">
                {roleLabel(current.role, locale)}
              </AppText>
            </View>
            <AppText
              variant="bodySmall"
              tone="ink2"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {nameOf(current.business)}
            </AppText>
          </View>
        ) : (
          <AppText variant="bodySmall" tone="ink2">
            {ACCOUNT_TEXT.title}
          </AppText>
        )}
      </View>
    </Surface>
  )
}
