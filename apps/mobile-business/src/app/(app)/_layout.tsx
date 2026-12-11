import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { FONT, useTheme } from '@/theme'
import { AppHeader } from '@/components/layout/AppHeader'

type IconName = React.ComponentProps<typeof Ionicons>['name']

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'الرئيسية', icon: 'home-outline' },
  { name: 'branches', title: 'الفروع', icon: 'location-outline' },
  { name: 'catalog', title: 'الكتالوج', icon: 'list-outline' },
  { name: 'team', title: 'الفريق', icon: 'people-outline' },
  { name: 'account', title: 'الحساب', icon: 'person-circle-outline' },
]

export default function AppLayout() {
  const { colors } = useTheme()
  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader />,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarActiveTintColor: colors.brandText,
        tabBarInactiveTintColor: colors.ink3,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.separator },
        tabBarLabelStyle: { fontFamily: FONT.medium, fontSize: 12 },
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
    </Tabs>
  )
}
