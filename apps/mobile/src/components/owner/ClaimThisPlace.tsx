import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { ListRow, ListSection } from '@/components/ui'
import { useOnlineClaims } from '@/hooks/useClaims'
import { canClaim, isStaff, useAuthStore } from '@/store/useAuthStore'

/**
 * "Is this your place? Claim it" on the place page. Shown only while online
 * claims are on, and never to staff. The public place doesn't say whether it
 * has an owner, so the server answers (a claim on an owned place becomes a
 * dispute for the platform to decide, never a change of owner).
 */
export function ClaimThisPlace({ place }: { place: Pick<PublicPlace, 'id'> }) {
  const router = useRouter()
  const enabled = useOnlineClaims()
  const user = useAuthStore((s) => s.user)
  if (!enabled || isStaff(user)) return null

  const open = () => {
    const target = { pathname: '/owner/claim/[placeId]', params: { placeId: place.id } } as const
    if (canClaim(user)) router.push(target)
    else
      router.push({
        pathname: '/owner/account',
        params: { next: `/owner/claim/${encodeURIComponent(place.id)}` },
      })
  }

  return (
    <ListSection>
      <ListRow
        icon="shield-checkmark-outline"
        title="ده مكانك؟ اطلب ملكيته"
        subtitle="صوّر المكان وانت فيه وفريقنا بيراجع طلبك."
        chevron
        onPress={open}
      />
    </ListSection>
  )
}
