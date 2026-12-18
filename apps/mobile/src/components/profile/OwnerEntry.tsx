import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { canClaim, isStaff, useAuthStore } from '@/store/useAuthStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'

/**
 * «أنا صاحب مكان»: the bridge to the claim flow, for people who are not
 * already owners or staff. Adding a place or business is staff-only, so
 * there is no add entry here.
 */
export function OwnerEntry() {
  const s = useAccountStrings().business
  const router = useRouter()
  const user = useAuthStore((st) => st.user)

  if (canClaim(user) || isStaff(user)) return null

  return (
    <ProfileGroup title={s.title}>
      <NavRow
        icon="storefront-outline"
        title={s.iAmOwner}
        subtitle={s.iAmOwnerNote}
        onPress={() => router.push('/owner/start')}
      />
    </ProfileGroup>
  )
}
