import React from "react"
import { Tabs } from "expo-router"
import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

function CustomTabBar({ state, descriptors, navigation }: any) {
  const tabs = [
    { key: "index", label: "اكتشف", icon: "compass" },
    { key: "map", label: "الخريطة", icon: "map-outline" },
    { key: "reels", label: "ريلز", icon: "play-circle-outline" },
    { key: "saved", label: "المحفوظات", icon: "bookmark-outline" },
    { key: "profile", label: "حسابي", icon: "person-outline" },
  ]

  return (
    <View style={styles.tabBarContainer}>
      {state.routes.map((route: any, index: number) => {
        const isFocused = state.index === index
        const tabInfo = tabs.find((t) => t.key === route.name) || {
          label: route.name,
          icon: "ellipse-outline",
        }

        const onPress = () => {
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          })

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name)
          }
        }

        if (isFocused) {
          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              activeOpacity={0.8}
              style={styles.activeTabPill}
            >
              <Ionicons name={tabInfo.icon as any} size={18} color="#FFFFFF" />
              <Text style={styles.activeTabText}>{tabInfo.label}</Text>
            </TouchableOpacity>
          )
        }

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            activeOpacity={0.7}
            style={styles.inactiveTab}
          >
            <Ionicons name={tabInfo.icon as any} size={20} color="#9CA3AF" />
            <Text style={styles.inactiveTabText}>{tabInfo.label}</Text>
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
      <Tabs.Screen name="index" options={{ title: "اكتشف" }} />
      <Tabs.Screen name="map" options={{ title: "الخريطة" }} />
      <Tabs.Screen name="reels" options={{ title: "ريلز" }} />
      <Tabs.Screen name="saved" options={{ title: "المحفوظات" }} />
      <Tabs.Screen name="profile" options={{ title: "حسابي" }} />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: "row-reverse", // RTL layout
    backgroundColor: "#161616",
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "space-around",
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
  },
  activeTabPill: {
    flexDirection: "row-reverse",
    alignItems: "center",
    backgroundColor: "#B4232A",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 25,
    gap: 6,
  },
  activeTabText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  inactiveTab: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 6,
  },
  inactiveTabText: {
    color: "#9CA3AF",
    fontSize: 11,
    fontWeight: "500",
  },
})
