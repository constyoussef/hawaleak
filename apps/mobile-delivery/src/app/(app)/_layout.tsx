import type { ColorValue } from 'react-native'
import { useEffect, useMemo } from 'react'
import { AppState } from 'react-native'
import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { isRunActive } from '@/lib/run'
import { STR } from '@/lib/strings'
import { applyQueue, useRiderStore } from '@/store/useRiderStore'
import { typeStyle, useTheme } from '@/theme'

/** No NetInfo here: the queue retries on foreground, on this interval and on pull-to-refresh. */
const RETRY_MS = 20_000

type IconName = keyof typeof Ionicons.glyphMap

const tab = (title: string, icon: IconName, iconOutline: IconName) => ({
  title,
  tabBarIcon: ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={focused ? icon : iconOutline} size={size} color={color} />
  ),
})

// Tab order is declared start-to-end; under forced RTL the first tab sits on the right.
export default function AppLayout() {
  const { colors } = useTheme()
  const serverTask = useRiderStore((s) => s.serverTask)
  const queue = useRiderStore((s) => s.queue)
  const runActive = useMemo(() => isRunActive(applyQueue(serverTask, queue)), [serverTask, queue])
  useEffect(() => {
    const store = useRiderStore.getState()
    void store.load()
    const timer = setInterval(() => void useRiderStore.getState().refresh(), RETRY_MS)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void useRiderStore.getState().refresh()
    })
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [])
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarActiveTintColor: colors.brandText,
        tabBarInactiveTintColor: colors.ink3,
        tabBarLabelStyle: typeStyle('label'),
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarStyle: {
          // A run covers the whole screen: no tabs while it is on.
          display: runActive ? 'none' : 'flex',
          backgroundColor: colors.surface,
          borderTopColor: colors.separator,
          borderTopWidth: 1,
          minHeight: 68,
        },
      }}
    >
      <Tabs.Screen name="index" options={tab(STR.home, 'bicycle', 'bicycle-outline')} />
      <Tabs.Screen name="history" options={tab(STR.history, 'time', 'time-outline')} />
      <Tabs.Screen name="account" options={tab(STR.account, 'person', 'person-outline')} />
      <Tabs.Screen name="account-password" options={{ href: null }} />
      <Tabs.Screen name="delete-account" options={{ href: null }} />
    </Tabs>
  )
}
