import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AppText } from '@/components/ui'
import { BigButton, Field } from '@/components/owner/OwnerUI'
import { api } from '@/lib/api'
import {
  MIN_PASSWORD,
  claimCodeComplete,
  normalizeClaimCodeInput,
  ownerAuthError,
} from '@/lib/ownerAuth'
import { isOwner, useAuthStore } from '@/store/useAuthStore'
import type { AuthResponse, ClaimInput, OwnerLoginInput } from '@hawaleak/types'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

type Mode = 'claim' | 'login'

/** Owner entry: redeem a claim card, or sign in to an existing owner account. */
export default function OwnerStartScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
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
      await setSession(data.data.accessToken, data.data.user)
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
        <View style={styles.segments}>
          {(
            [
              ['claim', 'عندي كارت'],
              ['login', 'عندي حساب'],
            ] as const
          ).map(([m, label]) => (
            <TouchableOpacity
              key={m}
              style={[styles.segment, mode === m && styles.segmentOn]}
              onPress={() => switchMode(m)}
              accessibilityRole="button"
            >
              <AppText variant="label" color={mode === m ? 'onBrand' : 'ink2'}>
                {label}
              </AppText>
            </TouchableOpacity>
          ))}
        </View>

        {claim ? (
          <>
            <AppText variant="body" color="ink2">
              الكود مكتوب على الكارت اللي فريق حواليك إداهولك.
            </AppText>
            <Field
              label="الكود"
              placeholder="ABCD-2345"
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              keyboardType="default"
              maxLength={9}
              value={code}
              onChangeText={(t) => setCode(normalizeClaimCodeInput(t))}
              style={styles.codeInput}
            />
          </>
        ) : (
          <AppText variant="body" color="ink2">
            ادخل برقم موبايلك وكلمة السر اللي عملتها قبل كده.
          </AppText>
        )}

        <Field
          label="رقم الموبايل"
          placeholder="01012345678"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          value={phone}
          onChangeText={setPhone}
        />
        <Field
          label="كلمة السر"
          hint={claim ? `${MIN_PASSWORD} حروف أو أرقام على الأقل. لو عندك حساب قبل كده اكتب نفس كلمة السر.` : undefined}
          secureTextEntry
          autoCapitalize="none"
          textContentType={claim ? 'newPassword' : 'password'}
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={claim ? undefined : submit}
        />
        {claim ? (
          <Field
            label="اكتب كلمة السر تاني"
            secureTextEntry
            autoCapitalize="none"
            textContentType="newPassword"
            value={confirm}
            onChangeText={setConfirm}
            onSubmitEditing={submit}
          />
        ) : null}

        {mismatch ? (
          <AppText variant="caption" color="danger">
            كلمتين السر مش زي بعض
          </AppText>
        ) : null}
        {error ? (
          <AppText variant="label" color="danger">
            {error}
          </AppText>
        ) : null}

        <BigButton
          label={claim ? (isOwner(user) ? 'ضيف المكان' : 'سجّل مكاني') : 'دخول'}
          onPress={submit}
          busy={busy}
          disabled={!ready}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { padding: space.xl, gap: space.lg },
    segments: { flexDirection: 'row', gap: space.sm },
    segment: {
      flex: 1,
      minHeight: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    segmentOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
    codeInput: { textAlign: 'center', letterSpacing: 3 },
  })
