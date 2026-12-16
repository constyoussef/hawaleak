import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AppText, Banner, Button, SegmentedControl, TextField } from '@/components/ui'
import { api } from '@/lib/api'
import {
  MIN_PASSWORD,
  claimCodeComplete,
  normalizeClaimCodeInput,
  ownerAuthError,
} from '@/lib/ownerAuth'
import { isOwner, useAuthStore } from '@/store/useAuthStore'
import type { AuthResponse, ClaimInput, OwnerLoginInput } from '@hawaleak/types'
import { useOwnerStrings } from '@/i18n/owner'
import { space, useThemedStyles, type Theme } from '@/theme'

type Mode = 'claim' | 'login'

/** Owner entry: redeem a claim card, or sign in to an existing owner account. */
export default function OwnerStartScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const t = useOwnerStrings()
  const params = useLocalSearchParams<{ mode?: Mode; phone?: string }>()
  const setSession = useAuthStore((s) => s.setSession)
  const user = useAuthStore((s) => s.user)
  const [mode, setMode] = useState<Mode>(params.mode === 'login' ? 'login' : 'claim')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState(params.phone ?? '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const claim = mode === 'claim'
  const mismatch = claim && confirm !== '' && confirm !== password
  const ready = claim
    ? claimCodeComplete(code) && phone.trim() !== '' && password.length >= MIN_PASSWORD && confirm === password
    : phone.trim() !== '' && password !== ''

  const switchMode = (m: Mode) => {
    setMode(m)
    setError(null)
  }

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      const { data } = claim
        ? await api.post<AuthResponse>('/auth/owner/claim', {
            code: code.replace('-', ''),
            phone: phone.trim(),
            password,
          } satisfies ClaimInput)
        : await api.post<AuthResponse>('/auth/owner/login', {
            phone: phone.trim(),
            password,
          } satisfies OwnerLoginInput)
      await setSession(data.data.accessToken, data.data.user, data.data.refreshToken)
      router.replace('/owner')
    } catch (e) {
      setError(ownerAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SegmentedControl
          options={[
            { value: 'claim', label: t.start.claimTab },
            { value: 'login', label: t.common.existingAccountTab },
          ]}
          value={mode}
          onChange={switchMode}
        />

        {claim ? (
          <>
            <AppText variant="bodyLarge" color="ink2">
              {t.start.codePrompt}
            </AppText>
            <TextField
              label={t.start.codeLabel}
              placeholder="ABCD-2345"
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              keyboardType="default"
              maxLength={9}
              ltr
              value={code}
              onChangeText={(txt) => setCode(normalizeClaimCodeInput(txt))}
            />
          </>
        ) : (
          <AppText variant="bodyLarge" color="ink2">
            {t.common.loginPrompt}
          </AppText>
        )}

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
          helper={
            claim
              ? t.start.claimPasswordHelper({ min: MIN_PASSWORD })
              : undefined
          }
          secureTextEntry
          autoCapitalize="none"
          textContentType={claim ? 'newPassword' : 'password'}
          ltr
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={claim ? undefined : submit}
        />
        {claim ? (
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
          label={
            claim
              ? isOwner(user)
                ? t.start.addPlaceButton
                : t.start.registerMyPlaceButton
              : t.common.loginButton
          }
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
