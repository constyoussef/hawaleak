import { Redirect, Stack } from 'expo-router'
import { LoadingState } from '@/components/states/ListStates'
import { isStaff, useAuthStore } from '@/store/useAuthStore'
import { useTheme } from '@/theme'
import { AppHeader } from '@/components/navigation/AppHeader'
import { useStaffStrings } from '@/i18n/staff'

/** Staff field tool. Only ADMIN / DATA_ENTRY; the API enforces it too. */
export default function StaffLayout() {
  const { colors } = useTheme()
  const t = useStaffStrings().layout
  const hydrated = useAuthStore((s) => s.hydrated)
  const user = useAuthStore((s) => s.user)

  if (!hydrated) return <LoadingState />
  if (!isStaff(user)) return <Redirect href="/login" />

  return (
    <Stack
      screenOptions={{
        header: (props) => <AppHeader {...props} />,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="add" options={{ title: '' }} />
      <Stack.Screen name="recent" options={{ title: '' }} />
      <Stack.Screen name="edit/[id]" options={{ title: '' }} />
      <Stack.Screen name="doctor" options={{ title: t.doctor }} />
    </Stack>
  )
}
