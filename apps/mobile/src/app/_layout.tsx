import "../../global.css"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { useEffect, useState } from "react"
import { I18nManager } from "react-native"
import { ThemeProvider, useTheme } from "@/theme"
import { useAuthStore } from "@/store/useAuthStore"

// Force RTL layout globally for the entire app (Arabic)
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true)
  I18nManager.forceRTL(true)
  // On iOS/Android the change takes effect after a reload
  // expo-updates or dev reload will apply it
}

function ThemedStack() {
  const { scheme, colors } = useTheme()
  const headerStyle = { headerTintColor: colors.accent, headerStyle: { backgroundColor: colors.canvas }, headerTitleStyle: { color: colors.ink } }
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Themed profile with its own floating back/save buttons over the cover. */}
        <Stack.Screen name="place/[id]" options={{ headerShown: false }} />
        {/* Reels left the tab bar; the screen stays as an always-dark stack route. */}
        <Stack.Screen name="reels" options={{ headerShown: false }} />
        <Stack.Screen name="category/[type]" options={{ ...headerStyle }} />
        <Stack.Screen name="search" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: "دخول فريق العمل", presentation: "modal", ...headerStyle }} />
        <Stack.Screen name="staff" options={{ headerShown: false }} />
      </Stack>
    </>
  )
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient())
  // Restore a signed-in session (token from the secure store) once on launch.
  useEffect(() => {
    useAuthStore.getState().hydrate()
  }, [])

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ThemedStack />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}
