import "../../global.css"
import { Stack } from "expo-router"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { useState } from "react"
import { I18nManager, Platform } from "react-native"

// Force RTL layout globally for the entire app (Arabic)
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true)
  I18nManager.forceRTL(true)
  // On iOS/Android the change takes effect after a reload
  // expo-updates or dev reload will apply it
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient())

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="place/[id]" options={{ title: "Place Details" }} />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}
