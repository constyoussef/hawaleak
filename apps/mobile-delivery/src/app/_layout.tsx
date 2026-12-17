import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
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
import { I18nProvider } from '@hawaleak/i18n'
import { ThemeProvider, useTheme } from '@/theme'
import { EmptyState } from '@/components/ui'
import { useDeliveryStrings } from '@/i18n/delivery'
import { reconcileStartupDirection } from '@/i18n/direction'
import { restoreSession } from '@/lib/auth'
import { useLanguageStore } from '@/store/useLanguageStore'
import { useSessionStore } from '@/store/useSessionStore'

SplashScreen.preventAutoHideAsync().catch(() => {})

function UpdateScreen() {
  const s = useDeliveryStrings()
  return <EmptyState icon="cloud-download-outline" title={s.updateTitle} note={s.updateBody} />
}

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
  const [langReady, setLangReady] = useState(() => useLanguageStore.persist.hasHydrated())

  useEffect(() => {
    if (useLanguageStore.persist.hasHydrated()) {
      setLangReady(true)
      return
    }
    return useLanguageStore.persist.onFinishHydration(() => setLangReady(true))
  }, [])

  useEffect(() => {
    if (langReady) reconcileStartupDirection(useLanguageStore.getState().language)
  }, [langReady])

  const ready = (fontsLoaded || !!fontError) && restored && langReady
  useEffect(() => {
    void restoreSession()
  }, [])
  // The splash stays up until the stored session and language are read.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {})
  }, [ready])

  if (!ready) return null

  return (
    <SafeAreaProvider>
      <I18nProvider store={useLanguageStore}>
        <ThemeProvider>
          {updateRequired ? <UpdateScreen /> : <ThemedStack />}
        </ThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>
  )
}
