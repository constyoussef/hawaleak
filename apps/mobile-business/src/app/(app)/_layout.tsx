import { useEffect } from 'react'
import { AppState } from 'react-native'
import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { typeScale, useTheme } from '@/theme'
import { loadBusinesses } from '@/lib/businessData'
import { AppHeader } from '@/components/layout/AppHeader'
import { useAccountSecurity } from '@/i18n/accountSecurity'
import { useBusinessCore } from '@/i18n/businessCore'

type IconName = React.ComponentProps<typeof Ionicons>['name']

export default function AppLayout() {
  const { colors } = useTheme()
  const core = useBusinessCore()
  const sec = useAccountSecurity()
  const tabs: { name: string; title: string; icon: IconName }[] = [
    { name: 'index', title: core.tabs.shop, icon: 'storefront-outline' },
    { name: 'branches', title: core.tabs.branches, icon: 'location-outline' },
    { name: 'catalog', title: core.tabs.catalog, icon: 'list-outline' },
    { name: 'team', title: core.tabs.team, icon: 'people-outline' },
    { name: 'account', title: core.tabs.account, icon: 'person-circle-outline' },
  ]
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
        tabBarLabelStyle: { fontFamily: typeScale.label.fontFamily, fontSize: typeScale.micro.fontSize },
      }}
    >
      {tabs.map((t) => (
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
      <Tabs.Screen name="branch/[id]" options={{ href: null, title: core.branchTitle }} />
      {/* Reached from the account security group, not tabs. */}
      <Tabs.Screen name="change-password" options={{ href: null, title: sec.password.title }} />
      <Tabs.Screen name="delete-account" options={{ href: null, title: sec.delete.title }} />
    </Tabs>
  )
}
