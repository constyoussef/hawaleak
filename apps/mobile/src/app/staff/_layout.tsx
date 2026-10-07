import { Redirect, Stack } from 'expo-router'
import { LoadingState } from '@/components/states/ListStates'
import { isStaff, useAuthStore } from '@/store/useAuthStore'
import { useTheme } from '@/theme'

/** Staff field tool. Only ADMIN / DATA_ENTRY; the API enforces it too. */
export default function StaffLayout() {
  const { colors } = useTheme()
  const hydrated = useAuthStore((s) => s.hydrated)
  const user = useAuthStore((s) => s.user)

  if (!hydrated) return <LoadingState />
  if (!isStaff(user)) return <Redirect href="/login" />

  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.accent,
        headerStyle: { backgroundColor: colors.canvas },
        headerTitleStyle: { color: colors.ink },
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="add" options={{ title: 'إضافة سريعة' }} />
      <Stack.Screen name="recent" options={{ title: 'إضافاتي' }} />
      <Stack.Screen name="edit/[id]" options={{ title: 'تعديل مكان' }} />
    </Stack>
  )
}
