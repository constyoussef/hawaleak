import type { ColorValue } from 'react-native'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { STR } from '@/lib/strings'
import { useRiderStore } from '@/store/useRiderStore'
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
        sceneStyle: { backgroundColor: colors.canvas },
        headerStyle: { backgroundColor: colors.canvas },
        headerShadowVisible: false,
        headerTintColor: colors.ink,
        headerTitleStyle: typeStyle('headline'),
        tabBarActiveTintColor: colors.brandText,
        tabBarInactiveTintColor: colors.ink3,
        tabBarLabelStyle: typeStyle('micro'),
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.separator },
      }}
    >
      <Tabs.Screen name="index" options={tab(STR.home, 'home', 'home-outline')} />
      <Tabs.Screen name="history" options={tab(STR.history, 'time', 'time-outline')} />
      <Tabs.Screen name="account" options={tab(STR.account, 'person', 'person-outline')} />
    </Tabs>
  )
}
