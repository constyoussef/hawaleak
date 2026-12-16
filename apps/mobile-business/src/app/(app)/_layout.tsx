import { useEffect } from 'react'
import { AppState } from 'react-native'
import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { typeScale, useTheme } from '@/theme'
import { loadBusinesses } from '@/lib/businessData'
import { AppHeader } from '@/components/layout/AppHeader'

type IconName = React.ComponentProps<typeof Ionicons>['name']

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'النهارده', icon: 'storefront-outline' },
  { name: 'branches', title: 'الفروع', icon: 'location-outline' },
  { name: 'catalog', title: 'الكتالوج', icon: 'list-outline' },
  { name: 'team', title: 'الفريق', icon: 'people-outline' },
  { name: 'account', title: 'الحساب', icon: 'person-circle-outline' },
]

export default function AppLayout() {
  const { colors } = useTheme()
  useEffect(() => {
    void loadBusinesses()
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void loadBusinesses()
    })
    return () => sub.remove()
  }, [])
  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader />,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarActiveTintColor: colors.brandText,
        tabBarInactiveTintColor: colors.ink3,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.panelBorder,
          borderTopWidth: 1,
          borderTopColor: colors.panelBorder,
          borderRadius: 30,
          marginHorizontal: 14,
          marginBottom: 10,
          minHeight: 68,
          paddingTop: 8,
          shadowColor: colors.sign,
          shadowOpacity: 0.5,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 8,
        },
        tabBarItemStyle: { borderRadius: 22, marginHorizontal: 2 },
        tabBarActiveBackgroundColor: colors.brandSoft,
        tabBarLabelStyle: { fontFamily: typeScale.label.fontFamily, fontSize: typeScale.micro.fontSize },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} size={size} color={color} />,
          }}
        />
      ))}
      {/* Reached from a branch card, not a tab. */}
      <Tabs.Screen name="branch/[id]" options={{ href: null, title: 'الفرع' }} />
    </Tabs>
  )
}
