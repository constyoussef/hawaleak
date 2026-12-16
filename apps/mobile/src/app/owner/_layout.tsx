import { Redirect, Stack, useSegments } from 'expo-router'
import { LoadingState } from '@/components/states/ListStates'
import { AppHeader } from '@/components/navigation/AppHeader'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { useOwnerStrings } from '@/i18n/owner'
import { useTheme } from '@/theme'

/**
 * Owner mode. Everything here needs an owner-mode session (a place owner,
 * or a USER who signed up to claim or add a business, P2.8) except `start`
 * (claim a card / sign in) and `account` (sign up / sign in for the claim
 * flows), which must work while signed out. The API enforces ownership too.
 */
export default function OwnerLayout() {
  const { colors } = useTheme()
  const t = useOwnerStrings()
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
      <Stack.Screen name="start" options={{ title: t.layout.startTitle }} />
      <Stack.Screen name="account" options={{ title: t.layout.accountTitle }} />
      <Stack.Screen name="requests" options={{ title: '' }} />
      <Stack.Screen name="claim/[placeId]" options={{ title: t.layout.claimTitle }} />
      <Stack.Screen name="add-business" options={{ title: t.layout.addBusinessTitle }} />
      <Stack.Screen name="submit/[businessId]" options={{ title: t.layout.submitTitle }} />
      <Stack.Screen name="answer/[id]" options={{ title: t.layout.answerTitle }} />
      <Stack.Screen name="index" options={{ title: t.layout.myPlaceTitle }} />
      <Stack.Screen name="[id]/index" options={{ title: '' }} />
      <Stack.Screen name="[id]/hours" options={{ title: '' }} />
      <Stack.Screen name="[id]/contact" options={{ title: '' }} />
      <Stack.Screen name="[id]/photos" options={{ title: '' }} />
      <Stack.Screen name="[id]/details" options={{ title: '' }} />
      <Stack.Screen name="[id]/doctors" options={{ title: '' }} />
      <Stack.Screen name="[id]/doctor" options={{ title: t.layout.doctorTitle }} />
    </Stack>
  )
}
