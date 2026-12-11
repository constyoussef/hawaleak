import { Redirect, Stack, useSegments } from 'expo-router'
import { LoadingState } from '@/components/states/ListStates'
import { AppHeader } from '@/components/navigation/AppHeader'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { useTheme } from '@/theme'

/**
 * Owner mode. Everything here needs an owner-mode session (a place owner,
 * or a USER who signed up to claim or add a business, P2.8) except `start`
 * (claim a card / sign in) and `account` (sign up / sign in for the claim
 * flows), which must work while signed out. The API enforces ownership too.
 */
export default function OwnerLayout() {
  const { colors } = useTheme()
  const segments = useSegments() as string[]
  const hydrated = useAuthStore((s) => s.hydrated)
  const user = useAuthStore((s) => s.user)
  const last = segments[segments.length - 1]
  const open = last === 'start' || last === 'account'

  if (!hydrated) return <LoadingState />
  if (!canClaim(user) && !open) return <Redirect href="/owner/start" />

  return (
    <Stack
      screenOptions={{
        header: (props) => <AppHeader {...props} />,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="start" options={{ title: 'أنا صاحب مكان' }} />
      <Stack.Screen name="account" options={{ title: 'حسابي' }} />
      <Stack.Screen name="requests" options={{ title: 'طلباتي' }} />
      <Stack.Screen name="claim/[placeId]" options={{ title: 'طلب ملكية' }} />
      <Stack.Screen name="add-business" options={{ title: 'ضيف نشاطي' }} />
      <Stack.Screen name="submit/[businessId]" options={{ title: 'إرسال للمراجعة' }} />
      <Stack.Screen name="answer/[id]" options={{ title: 'الرد على الفريق' }} />
      <Stack.Screen name="index" options={{ title: 'مكاني' }} />
      <Stack.Screen name="[id]/index" options={{ title: 'مكاني' }} />
      <Stack.Screen name="[id]/hours" options={{ title: 'المواعيد' }} />
      <Stack.Screen name="[id]/contact" options={{ title: 'الأرقام' }} />
      <Stack.Screen name="[id]/photos" options={{ title: 'الصور' }} />
      <Stack.Screen name="[id]/details" options={{ title: 'بيقدّم إيه / التوصيل' }} />
      <Stack.Screen name="[id]/doctors" options={{ title: 'الدكاترة' }} />
      <Stack.Screen name="[id]/doctor" options={{ title: 'دكتور' }} />
    </Stack>
  )
}
