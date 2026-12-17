import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { AppText, Banner, Button, SegmentedControl, TextField } from '@/components/ui'
import { signInOwner, signUpOwner } from '@/lib/ownerAccount'
import { MIN_PASSWORD, ownerAuthError } from '@/lib/ownerAuth'
import { signupError } from '@/lib/ownerClaims'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { useOwnerStrings } from '@/i18n/owner'
import { space, useThemedStyles, type Theme } from '@/theme'

type Mode = 'signup' | 'login'

/**
 * Where "Claim this place" and "Add my business" start for someone who is
 * not signed in: a new account (phone and password) or a sign-in. `next` is
 * where to go afterwards. The sign-up is one step today; a phone-code step
 * goes between the form and `signUpOwner` (lib/ownerAccount) when an SMS
 * provider exists, and this screen keeps its shape.
 */
export default function OwnerAccountScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const t = useOwnerStrings()
  const params = useLocalSearchParams<{ next?: string; mode?: Mode }>()
  const next = params.next || '/owner/requests'
  const setSession = useAuthStore((s) => s.setSession)
  const user = useAuthStore((s) => s.user)
  const [mode, setMode] = useState<Mode>(params.mode === 'login' ? 'login' : 'signup')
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

  if (canClaim(user)) return <Redirect href={next as never} />

  const switchMode = (m: Mode) => {
    setMode(m)
    setError(null)
  }

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      const auth = signup ? await signUpOwner(phone, password) : await signInOwner(phone, password)
      await setSession(auth.accessToken, auth.user, auth.refreshToken)
      router.replace(next as never)
    } catch (e) {
      setError(signup ? signupError(e) : ownerAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SegmentedControl
          options={[
            { value: 'signup', label: t.account.signupTab },
            { value: 'login', label: t.common.existingAccountTab },
          ]}
          value={mode}
          onChange={switchMode}
        />
        <AppText variant="bodyLarge" color="ink2">
          {signup ? t.account.signupPrompt : t.common.loginPrompt}
        </AppText>
        <TextField
          label={t.common.phoneLabel}
          placeholder="01012345678"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          ltr
          value={phone}
          onChangeText={setPhone}
        />
        <TextField
          label={t.common.passwordLabel}
          helper={signup ? t.account.passwordHelper({ min: MIN_PASSWORD }) : undefined}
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
            label={t.common.confirmPasswordLabel}
            error={mismatch ? t.common.passwordMismatch : undefined}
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
          label={signup ? t.account.signupSubmit : t.common.loginButton}
          size="lg"
          fullWidth
          onPress={submit}
          loading={busy}
          disabled={!ready}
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
