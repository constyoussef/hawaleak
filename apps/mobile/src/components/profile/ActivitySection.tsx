import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { useMyPlaces } from '@/hooks/useStaffPlaces'
import { ltr } from '@/lib/buildInfo'
import { isOwner, isStaff, useAuthStore } from '@/store/useAuthStore'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'

/** Staff: the field tool ("مساحة العمل"): quick add and what I added this week. Adding a place is staff-only. */
export function StaffWork() {
  const s = useAccountStrings().work
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  const mine = useMyPlaces()
  if (!isStaff(user)) return null
  const count = mine.data?.length
  return (
    <ProfileGroup title={s.staffTitle}>
      <NavRow
        solid
        icon="add"
        title={s.quickAdd}
        subtitle={s.quickAddNote}
        onPress={() => router.push('/staff/add')}
      />
      <NavRow
        icon="list-outline"
        title={s.myAdditions}
        subtitle={count ? s.myAdditionsRecent({ n: ltr(String(count)) }) : undefined}
        onPress={() => router.push('/staff/recent')}
      />
    </ProfileGroup>
  )
}

/**
 * Owners: «مكاني». «طلباتي» is the quick tile (ProfileTiles), not a row, so
 * it is not repeated here. There is no "add a business" entry: adding is staff-only.
 */
export function OwnerWork() {
  const s = useAccountStrings().work
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  if (!isOwner(user)) return null
  return (
    <ProfileGroup title={s.ownerTitle}>
      <NavRow
        icon="storefront-outline"
        title={s.myPlace}
        subtitle={user?.phone ? ltr(user.phone) : undefined}
        onPress={() => router.push('/owner')}
      />
    </ProfileGroup>
  )
}

/** «نشاطي»: what the signed-in person has done, only from existing flows. A guest has none. */
export function ActivitySection() {
  return (
    <>
      <StaffWork />
      <OwnerWork />
    </>
  )
}
