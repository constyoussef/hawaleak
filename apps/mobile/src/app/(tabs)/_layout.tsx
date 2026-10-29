import { Tabs } from 'expo-router/js-tabs'
import { TabBar } from '@/components/navigation/TabBar'

/** Custom JS tab bar (solid, identical on both platforms). Each screen draws its own header. */
export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'الرئيسية' }} />
      <Tabs.Screen name="map" options={{ title: 'الخريطة' }} />
      <Tabs.Screen name="saved" options={{ title: 'المحفوظات' }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي' }} />
    </Tabs>
  )
}
