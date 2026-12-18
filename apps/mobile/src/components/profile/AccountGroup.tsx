import { useRouter } from 'expo-router'
import { useAccountStrings } from '@/i18n/account'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { LogoutRow } from './LogoutRow'
import { NavRow } from './NavRow'
import { ProfileGroup } from './ProfileGroup'

/**
 * «الحساب»: signed in only. Change password (consumer and owner accounts),
 * then sign out and delete account together at the end, both in the danger colour.
 */
export function AccountGroup() {
  const s = useAccountStrings()
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  if (!user) return null
  const hasPassword = canClaim(user)
  return (
    <ProfileGroup title={s.accountGroup.title}>
      {hasPassword ? (
        <NavRow
          icon="key-outline"
          title={s.privacy.changePassword}
          onPress={() => router.push('/privacy/password')}
        />
      ) : null}
      <LogoutRow />
      {hasPassword ? (
        <NavRow
          icon="trash-outline"
          title={s.privacy.deleteAccount}
          destructive
          onPress={() => router.push('/privacy/delete-account')}
        />
      ) : null}
    </ProfileGroup>
  )
}
