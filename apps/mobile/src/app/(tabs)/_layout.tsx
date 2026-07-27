import { Tabs } from 'expo-router'
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'

function CustomTabBar({ state, descriptors, navigation }: any) {
  const tabs = [
    {
      key: 'index',
      label: 'اكتشف',
      icon: 'compass-outline',
      activeIcon: 'compass',
    },
    { key: 'map', label: 'الخريطة', icon: 'map-outline', activeIcon: 'map' },
    { key: 'reels', label: 'ريلز', icon: 'film-outline', activeIcon: 'film' },
    {
      key: 'saved',
      label: 'المحفوظات',
      icon: 'bookmark-outline',
      activeIcon: 'bookmark',
    },
    {
      key: 'profile',
      label: 'حسابي',
      icon: 'person-outline',
      activeIcon: 'person',
    },
  ]

  return (
    <View style={styles.tabBarContainer}>
      {state.routes.map((route: any, index: number) => {
        const isFocused = state.index === index
        const tabInfo = tabs.find((t) => t.key === route.name) || {
          label: route.name,
          icon: 'ellipse-outline',
          activeIcon: 'ellipse',
        }

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          })

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name)
          }
        }

        const iconName = isFocused ? tabInfo.activeIcon : tabInfo.icon

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            activeOpacity={0.7}
            style={styles.tabItem}
          >
            <View
              style={[styles.iconWrapper, isFocused && styles.activeIconGlow]}
            >
              <Ionicons
                name={iconName as any}
                size={22}
                color={isFocused ? '#FFA7A1' : '#9CA3AF'}
              />
            </View>
            <Text style={[styles.tabLabel, isFocused && styles.activeTabLabel]}>
              {tabInfo.label}
            </Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'اكتشف' }} />
      <Tabs.Screen name="map" options={{ title: 'الخريطة' }} />
      <Tabs.Screen name="reels" options={{ title: 'Reels' }} />
      <Tabs.Screen name="saved" options={{ title: 'المحفوظات' }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي' }} />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: 'row-reverse', // RTL layout
    backgroundColor: 'rgba(18, 21, 35, 0.96)',
    paddingTop: 8,
    paddingBottom: 20,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    elevation: 25,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrapper: {
    width: 52,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  activeIconGlow: {
    backgroundColor: 'rgba(255, 167, 161, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 167, 161, 0.4)',
    shadowColor: '#FFA7A1',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 6,
  },
  tabLabel: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: 'Cairo',
  },
  activeTabLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontFamily: 'Cairo',
  },
})
