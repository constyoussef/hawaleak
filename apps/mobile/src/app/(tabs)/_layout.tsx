import { Tabs } from 'expo-router/js-tabs'
import { TabBar } from '@/components/navigation/TabBar'
import { useTabsStrings } from '@/i18n/tabs'

/** Custom JS tab bar (solid, identical on both platforms). Each screen draws its own header. */
export default function TabLayout() {
  const s = useTabsStrings()
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: s.home }} />
      <Tabs.Screen name="map" options={{ title: s.map }} />
      <Tabs.Screen name="saved" options={{ title: s.saved }} />
      <Tabs.Screen name="profile" options={{ title: s.profile }} />
    </Tabs>
  )
}
