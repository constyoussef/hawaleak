import type { ColorValue } from 'react-native'
import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { typeStyle, useTheme } from '@/theme'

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
      <Tabs.Screen name="index" options={tab('الرئيسية', 'home', 'home-outline')} />
      <Tabs.Screen name="history" options={tab('السجل', 'time', 'time-outline')} />
      <Tabs.Screen name="account" options={tab('الحساب', 'person', 'person-outline')} />
    </Tabs>
  )
}
