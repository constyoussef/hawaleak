import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { ListRow, ListSection } from '@/components/ui'
import { isOwner, useAuthStore } from '@/store/useAuthStore'

/** Account tab entry for place owners: sign in / claim a card, or open "مكاني". */
export function OwnerEntry() {
  const router = useRouter()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)

  if (isOwner(user)) {
    return (
      <ListSection header="صاحب مكان">
        <ListRow
          icon="storefront"
          title="مكاني"
          subtitle={user!.phone ?? undefined}
          chevron
          onPress={() => router.push('/owner')}
        />
        <ListRow
          icon="log-out-outline"
          title="خروج"
          onPress={async () => {
            await signOut()
            qc.removeQueries({ queryKey: ['owner'] })
          }}
        />
      </ListSection>
    )
  }

  // Staff sessions have their own entry; no second role at once.
  if (user) return null

  return (
    <ListSection header="صاحب مكان">
      <ListRow
        icon="storefront-outline"
        title="أنا صاحب مكان"
        chevron
        onPress={() => router.push('/owner/start')}
      />
    </ListSection>
  )
}
