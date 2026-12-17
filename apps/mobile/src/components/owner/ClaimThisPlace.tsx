import type { ReactElement } from 'react'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { ListRow, ListSection } from '@/components/ui'
import { useOnlineClaims } from '@/hooks/useClaims'
import { canClaim, isStaff, useAuthStore } from '@/store/useAuthStore'
import { useOwnerStrings } from '@/i18n/owner'

/**
 * "Is this your place? Claim it" on the place page. Shown only while online
 * claims are on, and never to staff. The public place doesn't say whether it
 * has an owner, so the server answers (a claim on an owned place becomes a
 * dispute for the platform to decide, never a change of owner).
 */
export function ClaimThisPlace({
  place,
  frame,
}: {
  place: Pick<PublicPlace, 'id'>
  /** Wraps the row in a panel (Ember's glass); the panel is skipped when the row is hidden. */
  frame?: (row: ReactElement) => ReactElement
}) {
  const router = useRouter()
  const t = useOwnerStrings()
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

  const row = (
    <ListSection>
      <ListRow
        icon="shield-checkmark-outline"
        title={t.claimThisPlace.title}
        subtitle={t.claimThisPlace.subtitle}
        chevron
        onPress={open}
      />
    </ListSection>
  )
  return frame ? frame(row) : row
}
