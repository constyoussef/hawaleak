import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { AppText, Banner, Button, SegmentedControl, TextField } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { signInOwner, signUpOwner } from '@/lib/ownerAccount'
import { MIN_PASSWORD, ownerAuthError } from '@/lib/ownerAuth'
import { signupError } from '@/lib/ownerClaims'
import { useAuthStore } from '@/store/useAuthStore'
import { space, useThemedStyles, type Theme } from '@/theme'

type Mode = 'signup' | 'login'

/**
 * Sign-in sheet for the assistant: phone and password, with a sign-up option
 * (the owner-mode endpoints; a new account is a plain USER, which has
 * `ai.use`). Opened by every AI entry point while signed out; on success it
 * continues to /ai with the same `q`. Nothing here calls an AI route.
 */
export default function AiSignInScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const client = useQueryClient()
  const { q, t } = useLocalSearchParams<{ q?: string; t?: string }>()
  const setSession = useAuthStore((s) => s.setSession)
  const signedIn = useAuthStore((s) => !!s.token)
  const [mode, setMode] = useState<Mode>('signup')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const signup = mode === 'signup'
  const mismatch = signup && confirm !== '' && confirm !== password
  const ready = signup
    ? phone.trim() !== '' && password.length >= MIN_PASSWORD && confirm === password
    : phone.trim() !== '' && password !== ''
  const next = {
    pathname: '/ai',
    params: q ? { q, t: t ?? String(Date.now()) } : undefined,
  } as const

  if (signedIn && !busy) return <Redirect href={next} />

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      const auth = signup ? await signUpOwner(phone, password) : await signInOwner(phone, password)
      await setSession(auth.accessToken, auth.user, auth.refreshToken)
      // A different account than before: nothing cached for the last one.
      client.removeQueries({ queryKey: ['ai'] })
      router.replace(next)
    } catch (e) {
      setError(signup ? signupError(e) : ownerAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="largeHeading" accessibilityRole="header">
          {ai.signIn.title}
        </AppText>
        <AppText variant="bodyLarge" color="ink2">
          {ai.signIn.reason}
        </AppText>
        <SegmentedControl
          options={[
            { value: 'signup', label: ai.signIn.signup },
            { value: 'login', label: ai.signIn.login },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m)
            setError(null)
          }}
        />
        <TextField
          label={ai.signIn.phone}
          placeholder="01012345678"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          ltr
          value={phone}
          onChangeText={setPhone}
        />
        <TextField
          label={ai.signIn.password}
          helper={signup ? ai.signIn.passwordHelper : undefined}
          secureTextEntry
          autoCapitalize="none"
          textContentType={signup ? 'newPassword' : 'password'}
          ltr
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={signup ? undefined : submit}
        />
        {signup ? (
          <TextField
            label={ai.signIn.confirm}
            error={mismatch ? ai.signIn.mismatch : undefined}
            secureTextEntry
            autoCapitalize="none"
            textContentType="newPassword"
            ltr
            value={confirm}
            onChangeText={setConfirm}
            onSubmitEditing={submit}
          />
        ) : null}
        {error ? <Banner variant="warning" message={error} /> : null}
        <Button
          label={signup ? ai.signIn.submitSignup : ai.signIn.submitLogin}
          size="lg"
          fullWidth
          onPress={submit}
          loading={busy}
          disabled={!ready}
        />
        <Button
          label={ai.signIn.close}
          variant="plain"
          fullWidth
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { padding: space.xl, gap: space.lg, paddingBottom: space.xxxl },
  })
