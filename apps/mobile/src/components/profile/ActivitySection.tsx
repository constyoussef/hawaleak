import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { useMyClaims, useOnlineClaims } from '@/hooks/useClaims'
import { useMyPlaces } from '@/hooks/useStaffPlaces'
import { ltr } from '@/lib/buildInfo'
import { isOpenClaim } from '@/lib/ownerClaims'
import { canClaim, isOwner, isStaff, useAuthStore } from '@/store/useAuthStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'


/** Staff: the field tool ("مساحة العمل"): quick add and what I added this week. */
function StaffWork() {
  const s = useAccountStrings().work
  const router = useRouter()
  const mine = useMyPlaces()
  const count = mine.data?.length
  return (
    <ProfileGroup title={s.staffTitle}>
      <NavRow icon="add-circle-outline" title={s.quickAdd} onPress={() => router.push('/staff/add')} />
      <NavRow
        icon="list-outline"
        title={s.myAdditions}
        subtitle={count ? s.myAdditionsRecent({ n: ltr(String(count)) }) : undefined}
        onPress={() => router.push('/staff/recent')}
      />
    </ProfileGroup>
  )
}

/** Owners and people who signed up to claim: my place, my requests, add a business. */
function OwnerWork() {
  const s = useAccountStrings().work
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  const onlineClaims = useOnlineClaims()
  const claims = useMyClaims()
  const open = claims.data?.filter((c) => isOpenClaim(c.status)).length

  return (
    <ProfileGroup title={s.ownerTitle}>
      {isOwner(user) ? (
        <NavRow
          icon="storefront-outline"
          title={s.myPlace}
          subtitle={user?.phone ? ltr(user.phone) : undefined}
          onPress={() => router.push('/owner')}
        />
      ) : null}
      {onlineClaims ? (
        <NavRow
          icon="document-text-outline"
          title={s.myRequests}
          subtitle={open ? s.myRequestsOpen({ n: ltr(String(open)) }) : undefined}
          onPress={() => router.push('/owner/requests')}
        />
      ) : null}
      {onlineClaims ? (
        <NavRow icon="add-circle-outline" title={s.addBusiness} onPress={() => router.push('/owner/add-business')} />
      ) : null}
    </ProfileGroup>
  )
}

/**
 * «نشاطي»: what the signed-in person has done, only from existing flows and
 * real data. A guest has none (consumers have no account), so nothing renders.
 */
export function ActivitySection() {
  const user = useAuthStore((st) => st.user)
  if (isStaff(user)) return <StaffWork />
  if (canClaim(user)) return <OwnerWork />
  return null
}
