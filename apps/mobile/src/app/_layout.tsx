import "../../global.css"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { useState } from "react"
import { I18nManager } from "react-native"
import { ThemeProvider, useTheme } from "@/theme"

// Force RTL layout globally for the entire app (Arabic)
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true)
  I18nManager.forceRTL(true)
  // On iOS/Android the change takes effect after a reload
  // expo-updates or dev reload will apply it
}

function ThemedStack() {
  const { scheme, colors } = useTheme()
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Full-bleed photo screen with its own glass header (PlaceHeader). */}
        <Stack.Screen name="place/[id]" options={{ headerShown: false }} />
      </Stack>
    </>
  )
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient())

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
