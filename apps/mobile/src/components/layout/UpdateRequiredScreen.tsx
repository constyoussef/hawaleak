import { useEffect, useState } from 'react'
import { Linking, Platform, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import Constants from 'expo-constants'
import * as Updates from 'expo-updates'
import { Button, Text } from '@/components/ui'
import { useUpdateStrings } from '@/i18n/update'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { storeUrlFor, type UpdateUrls } from '@/lib/appVersion'

/**
 * Full-screen "update required" (M1.1, ADR-034), shown instead of the app
 * when the API answered 426. Offers an OTA reload when one is available or
 * already downloaded, and the store when this build is too old for OTA.
 */
export function UpdateRequiredScreen() {
  const { colors } = useTheme()
  const s = useUpdateStrings()
  const styles = useThemedStyles(makeStyles)
  const { isUpdateAvailable, isUpdatePending } = Updates.useUpdates()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  // Ask the update server once; a dev client or Expo Go has no updates.
  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return
    Updates.checkForUpdateAsync().catch(() => {})
  }, [])

  const storeUrl = storeUrlFor(
    Platform.OS,
    (Constants.expoConfig?.extra as { updateUrls?: UpdateUrls } | undefined)?.updateUrls,
  )
  const canReload = isUpdatePending || isUpdateAvailable

  const reload = async () => {
    setBusy(true)
    setFailed(false)
    try {
      if (!isUpdatePending) await Updates.fetchUpdateAsync()
      await Updates.reloadAsync()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.body}>
        <View style={styles.badge}>
          <Ionicons name="arrow-up-circle-outline" size={40} color={colors.brandText} />
        </View>
        <Text variant="title" style={styles.center} accessibilityRole="header">
          {s.required.title}
        </Text>
        <Text variant="body" color="ink2" style={styles.center}>
          {s.required.body}
        </Text>
        {failed ? (
          <Text variant="callout" color="danger" style={styles.center} accessibilityLiveRegion="polite">
            {s.required.failed}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        {canReload ? (
          <Button label={s.required.reloadButton} icon="refresh" size="lg" fullWidth loading={busy} onPress={reload} />
        ) : null}
        {storeUrl ? (
          <Button
            label={Platform.OS === 'ios' ? s.required.openTestFlight : s.required.openStore}
            variant={canReload ? 'secondary' : 'primary'}
            size="lg"
            fullWidth
            onPress={() => Linking.openURL(storeUrl).catch(() => {})}
          />
        ) : null}
      </View>
    </SafeAreaView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: t.colors.canvas, paddingHorizontal: space.xxl },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
    badge: {
      width: 80,
      height: 80,
      borderRadius: radius.xl,
      backgroundColor: t.colors.brandSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: space.sm,
    },
    center: { textAlign: 'center' },
    actions: { gap: space.md, paddingBottom: space.xxl },
  })
