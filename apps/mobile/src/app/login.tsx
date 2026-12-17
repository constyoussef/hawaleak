import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { AppText, Banner, Button, TextField, Wordmark } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { useAuthStrings } from '@/i18n/auth'
import { api } from '@/lib/api'
import type { AuthResponse } from '@hawaleak/types'
import { isStaff, useAuthStore } from '@/store/useAuthStore'
import { space, useThemedStyles, type Theme } from '@/theme'

/** Staff sign-in (field collection). Owners will sign in here too later. */
export default function LoginScreen() {
  const styles = useThemedStyles(makeStyles)
  const s = useAuthStrings()
  const router = useRouter()
  const setSession = useAuthStore((s) => s.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', {
        email: email.trim(),
        password,
      })
      if (!isStaff(data.data.user)) throw new Error('not-staff')
      await setSession(data.data.accessToken, data.data.user, data.data.refreshToken)
      router.replace('/staff/add')
    } catch (e) {
      const status = isAxiosError(e) ? e.response?.status : undefined
      setError(
        status === 401 || status === 403 || (e as Error).message === 'not-staff'
          ? s.errors.invalidCredentials
          : s.errors.network,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenSafeArea bottom>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.fill}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.brand}>
              <Wordmark />
            </View>
            <View style={styles.heading}>
              <AppText variant="largeHeading" accessibilityRole="header">
                {s.title}
              </AppText>
              <AppText variant="bodyLarge" color="ink2">
                {s.subtitle}
              </AppText>
            </View>
            <TextField
              label={s.emailLabel}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              ltr
              value={email}
              onChangeText={setEmail}
            />
            <TextField
              label={s.passwordLabel}
              secureTextEntry
              textContentType="password"
              ltr
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
            />
            {error ? <Banner variant="warning" message={error} /> : null}
            <Button
              label={s.submit}
              size="lg"
              fullWidth
              loading={busy}
              disabled={!email || !password}
              onPress={submit}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    fill: { flex: 1 },
    content: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.lg },
    brand: { alignItems: 'center', marginBottom: space.xl },
    heading: { gap: space.xs, marginBottom: space.sm },
  })
