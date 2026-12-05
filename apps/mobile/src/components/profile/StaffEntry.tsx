import { useRouter } from 'expo-router'
import { ListRow, ListSection } from '@/components/ui'
import { isOwner, isStaff, useAuthStore } from '@/store/useAuthStore'

/** Account tab entry to the staff field tool (not in the consumer navigation). */
export function StaffEntry() {
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)

  if (!isStaff(user)) {
    if (isOwner(user)) return null
    return (
      <ListSection>
        <ListRow
          icon="briefcase-outline"
          title="دخول فريق العمل"
          chevron
          onPress={() => router.push('/login')}
        />
      </ListSection>
    )
  }

  return (
    <ListSection header={`فريق العمل · ${user!.email}`}>
      <ListRow
        icon="add-circle"
        title="إضافة سريعة"
        chevron
        onPress={() => router.push('/staff/add')}
      />
      <ListRow
        icon="list"
        title="إضافاتي"
        chevron
        onPress={() => router.push('/staff/recent')}
      />
      <ListRow icon="log-out-outline" title="خروج" onPress={() => signOut()} />
    </ListSection>
  )
}
