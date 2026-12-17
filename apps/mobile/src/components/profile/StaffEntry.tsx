import { Pressable, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { AppText } from '@/components/ui'
import { useAccountStrings } from '@/i18n/account'
import { canClaim, isStaff, useAuthStore } from '@/store/useAuthStore'
import { space } from '@/theme'

/**
 * A discreet staff sign-in link for people who are not signed in. Staff and
 * owners already have a session, so it is hidden for them; the staff tools
 * live under «مساحة العمل» (ActivitySection).
 */
export function StaffEntry() {
  const account = useAccountStrings()
  const router = useRouter()
  const user = useAuthStore((st) => st.user)
  if (isStaff(user) || canClaim(user)) return null
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={account.team.signIn}
      onPress={() => router.push('/login')}
      hitSlop={space.sm}
      style={styles.link}
    >
      <AppText variant="caption" color="ink3">
        {account.team.signIn}
      </AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
