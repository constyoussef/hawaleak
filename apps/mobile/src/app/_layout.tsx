import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useEffect, useState } from 'react'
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
import { I18nManager, StyleSheet, View } from 'react-native'
import { I18nProvider } from '@hawaleak/i18n'
import { ThemeProvider, useMotion, useTheme } from '@/theme'
import { useLanguageStore } from '@/store/useLanguageStore'
import { useAuthStore } from '@/store/useAuthStore'
import { ToastProvider } from '@/components/ui'
import { AppHeader } from '@/components/navigation/AppHeader'
import { UpdateRequiredScreen } from '@/components/layout/UpdateRequiredScreen'
import { useUpdateGate } from '@/store/useUpdateGate'
import { useUsageLifecycle } from '@/hooks/useUsageLifecycle'
import { useStartupUpdate } from '@/hooks/useStartupUpdate'
import { StartupUpdateScreen } from '@/components/layout/StartupUpdateScreen'

// Native startup (AppDelegate / MainApplication) makes the first launch RTL; this is only a fallback for Expo Go or a stale native build.
if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true)
  I18nManager.forceRTL(true)
}

SplashScreen.preventAutoHideAsync().catch(() => {})

function ThemedStack() {
  const { scheme, colors } = useTheme()
  const { reduced } = useMotion()
  // The API answered 426: the update screen covers the app (M1.1). The
  // navigator stays mounted (expo-router needs it) but hidden from screen readers.
  const updateRequired = useUpdateGate((s) => s.required)
  useUsageLifecycle()
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View
        style={styles.fill}
        importantForAccessibility={updateRequired ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={updateRequired}
      >
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: colors.canvas },
            // Our own header everywhere: the system one differs per platform.
            header: (props) => <AppHeader {...props} />,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          {/* Themed profile with its own floating back/save buttons over the cover. */}
          {/* The card-to-page hand-off: a soft fade, none under Reduce Motion. */}
          <Stack.Screen
            name="place/[id]"
            options={{ headerShown: false, animation: reduced ? 'none' : 'fade' }}
          />
          {/* Reels left the tab bar; the screen stays as an always-dark stack route. */}
          <Stack.Screen
            name="doctor/[id]"
            options={{ headerShown: false, animation: reduced ? 'none' : 'fade' }}
          />
          <Stack.Screen name="reels" options={{ headerShown: false }} />
          <Stack.Screen name="category/[type]" />
          <Stack.Screen name="search" options={{ headerShown: false }} />
          <Stack.Screen
            name="login"
            options={{
              title: 'دخول فريق العمل',
              presentation: 'modal',
            }}
          />
          <Stack.Screen name="privacy/usage" options={{ headerShown: false }} />
          <Stack.Screen name="staff" options={{ headerShown: false }} />
          <Stack.Screen name="owner" options={{ headerShown: false }} />
          {/* Dev-only primitives gallery; redirects home in production. */}
          <Stack.Screen name="dev-gallery" options={{ title: 'Gallery' }} />
          {/* Hawaleak AI: the workspace and history have their own headers; sign-in is a sheet. */}
          <Stack.Screen name="ai/index" options={{ headerShown: false }} />
          <Stack.Screen name="ai/history" options={{ headerShown: false }} />
          <Stack.Screen name="ai/sign-in" options={{ headerShown: false, presentation: 'modal' }} />
        </Stack>
      </View>
      {updateRequired ? (
        <View style={StyleSheet.absoluteFill}>
          <UpdateRequiredScreen />
        </View>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient())
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
    Alexandria_500Medium,
    Alexandria_700Bold,
    Alexandria_800ExtraBold,
  })
  const fontsReady = fontsLoaded || !!fontError
  // Cold-start OTA check (at most ~6 s while the splash stays up). 'done' = open the app.
  const updatePhase = useStartupUpdate()
  const updating = updatePhase === 'downloading' || updatePhase === 'applying'
  useEffect(() => {
    if (fontsReady && updatePhase !== 'checking') SplashScreen.hideAsync().catch(() => {})
  }, [fontsReady, updatePhase])
  // Restore a signed-in session (token from the secure store) once on launch.
  useEffect(() => {
    useAuthStore.getState().hydrate()
  }, [])

  if (!fontsReady || updatePhase === 'checking') return null

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <I18nProvider store={useLanguageStore}>
          <ThemeProvider>
            {updating ? (
              <>
                <StatusBar style="light" />
                <StartupUpdateScreen phase={updatePhase} />
              </>
            ) : (
              <ToastProvider>
                <ThemedStack />
              </ToastProvider>
            )}
          </ThemeProvider>
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}
