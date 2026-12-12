import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useEffect } from 'react'
import * as SplashScreen from 'expo-splash-screen'
import { useFonts } from 'expo-font'
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic'
import {
  Alexandria_500Medium,
  Alexandria_700Bold,
  Alexandria_800ExtraBold,
} from '@expo-google-fonts/alexandria'
import { I18nManager } from 'react-native'
import { ThemeProvider, useTheme } from '@/theme'
import { EmptyState } from '@/components/ui'
import { restoreSession } from '@/lib/auth'
import { STR } from '@/lib/strings'
import { useSessionStore } from '@/store/useSessionStore'

// Native startup makes the first launch RTL; this is only a fallback for Expo Go or a stale native build.
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true)
  I18nManager.forceRTL(true)
}

SplashScreen.preventAutoHideAsync().catch(() => {})

function ThemedStack() {
  const { scheme, colors } = useTheme()
  const signedIn = useSessionStore((s) => s.status === 'signedIn')
  const mustChange = useSessionStore((s) => s.mustChangePassword)
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && mustChange}>
          <Stack.Screen name="(password)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !mustChange}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  )
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
    Alexandria_500Medium,
    Alexandria_700Bold,
    Alexandria_800ExtraBold,
  })
  const restored = useSessionStore((s) => s.status !== 'restoring')
  const updateRequired = useSessionStore((s) => s.updateRequired)
  const ready = (fontsLoaded || !!fontError) && restored
  useEffect(() => {
    void restoreSession()
  }, [])
  // The splash stays up until the stored session is read: no sign-in flash for a signed-in rider.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {})
  }, [ready])

  if (!ready) return null

  if (updateRequired) {
    return (
      <SafeAreaProvider>
        <ThemeProvider>
          <EmptyState icon="cloud-download-outline" title={STR.updateTitle} note={STR.updateBody} />
        </ThemeProvider>
      </SafeAreaProvider>
    )
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedStack />
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
