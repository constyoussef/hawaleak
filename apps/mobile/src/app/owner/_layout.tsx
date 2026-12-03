import { Redirect, Stack, useSegments } from 'expo-router'
import { LoadingState } from '@/components/states/ListStates'
import { AppHeader } from '@/components/navigation/AppHeader'
import { isOwner, useAuthStore } from '@/store/useAuthStore'
import { useTheme } from '@/theme'

/**
 * Owner mode. Everything here needs an owner session except `start`
 * (claim a card / sign in), which must work while signed out. The API
 * enforces ownership too.
 */
export default function OwnerLayout() {
  const { colors } = useTheme()
  const segments = useSegments() as string[]
  const hydrated = useAuthStore((s) => s.hydrated)
  const user = useAuthStore((s) => s.user)
  const onStart = segments[segments.length - 1] === 'start'

  if (!hydrated) return <LoadingState />
  if (!isOwner(user) && !onStart) return <Redirect href="/owner/start" />

  return (
    <Stack
      screenOptions={{
        header: (props) => <AppHeader {...props} />,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="start" options={{ title: 'أنا صاحب مكان' }} />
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
