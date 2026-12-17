import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { useOnlineClaims } from '@/hooks/useClaims'
import { canClaim, isStaff, useAuthStore } from '@/store/useAuthStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'


/** Where "Add my business" sends someone who is not signed in: sign up first, then the form. */
export const ADD_BUSINESS_VIA_ACCOUNT = {
  pathname: '/owner/account',
  params: { next: '/owner/add-business' },
} as const

/**
 * «أنا صاحب مكان»: the bridge to the owner flow (sign in or claim a card, and
 * add a business when online claims are on). Only for people who are not
 * already owners or staff; owners reach their places from «نشاطي».
 */
export function OwnerEntry() {
  const account = useAccountStrings()
  const s = account.business
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  const onlineClaims = useOnlineClaims()

  if (canClaim(user) || isStaff(user)) return null

  return (
    <ProfileGroup title={s.title}>
      <NavRow
        icon="storefront-outline"
        title={s.iAmOwner}
        subtitle={s.iAmOwnerNote}
        onPress={() => router.push('/owner/start')}
      />
      {onlineClaims ? (
        <NavRow
          icon="add-circle-outline"
          title={account.work.addBusiness}
          onPress={() => router.push(ADD_BUSINESS_VIA_ACCOUNT)}
        />
      ) : null}
    </ProfileGroup>
  )
}
