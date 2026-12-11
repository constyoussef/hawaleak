import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { ListRow, ListSection } from '@/components/ui'
import { useOnlineClaims } from '@/hooks/useClaims'
import { logout } from '@/lib/api'
import { canClaim, isOwner, isStaff, useAuthStore } from '@/store/useAuthStore'

/** Where "Add my business" sends someone who is not signed in: sign up first, then the form. */
export const ADD_BUSINESS_VIA_ACCOUNT = {
  pathname: '/owner/account',
  params: { next: '/owner/add-business' },
} as const

/**
 * Account tab entry for place owners: sign in / claim a card, open "مكاني",
 * and (when online claims are on) "طلباتي" and "ضيف نشاطي". A USER who
 * signed up to claim a place has the same requests entries.
 */
export function OwnerEntry() {
  const router = useRouter()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const onlineClaims = useOnlineClaims()

  const signOut = async () => {
    await logout()
    qc.removeQueries({ queryKey: ['owner'] })
  }

  if (canClaim(user)) {
    return (
      <ListSection header={isOwner(user) ? 'صاحب مكان' : 'طلبات الملكية'}>
        {isOwner(user) ? (
          <ListRow
            icon="storefront"
            title="مكاني"
            subtitle={user!.phone ?? undefined}
            chevron
            onPress={() => router.push('/owner')}
          />
        ) : null}
        {onlineClaims ? (
          <>
            <ListRow icon="document-text-outline" title="طلباتي" chevron onPress={() => router.push('/owner/requests')} />
            <ListRow icon="add-circle-outline" title="ضيف نشاطي" chevron onPress={() => router.push('/owner/add-business')} />
          </>
        ) : null}
        <ListRow icon="log-out-outline" title="خروج" onPress={signOut} />
      </ListSection>
    )
  }

  // Staff sessions have their own entry; no second role at once.
  if (isStaff(user)) return null

  return (
    <ListSection header="صاحب مكان">
      <ListRow
        icon="storefront-outline"
        title="أنا صاحب مكان"
        chevron
        onPress={() => router.push('/owner/start')}
      />
      {onlineClaims ? (
        <ListRow
          icon="add-circle-outline"
          title="ضيف نشاطي"
          chevron
          onPress={() => router.push(ADD_BUSINESS_VIA_ACCOUNT)}
        />
      ) : null}
    </ListSection>
  )
}
