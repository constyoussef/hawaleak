import { useState } from 'react'
import { View } from 'react-native'
import { AppText, Button, Screen, TextField } from '@/components/ui'
import { SIGN_IN_ERRORS, signIn } from '@/lib/auth'
import { STR, type SignInFailure } from '@/lib/strings'
import { radius, space, useTheme } from '@/theme'
import { useSessionStore } from '@/store/useSessionStore'

/** Phone + password sign-in for riders (POST /rider/auth/login). */
export default function SignInScreen() {
  const { colors } = useTheme()
  const notice = useSessionStore((s) => s.notice)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<SignInFailure | null>(null)

  const canSubmit = phone.trim().length > 0 && password.length > 0 && !busy

  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      // Success flips the session store; the root layout then routes on.
      const result = await signIn(phone, password)
      if (!result.ok) setError(result.reason)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ gap: space.xl, paddingTop: space.giant }}>
        <AppText variant="largeHeading" center>
          {STR.appName}
        </AppText>
        {notice === 'expired' ? (
          <View
            accessibilityRole="alert"
            style={{ backgroundColor: colors.surface2, borderRadius: radius.md, padding: space.lg }}
          >
            <AppText variant="bodySmall">{STR.expired}</AppText>
          </View>
        ) : null}
        <View style={{ gap: space.lg }}>
          <TextField
            label={STR.phone}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phone}
            onChangeText={setPhone}
            disabled={busy}
          />
          <TextField
            label={STR.password}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            disabled={busy}
            onSubmitEditing={submit}
          />
        </View>
        {error ? (
          <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
            {SIGN_IN_ERRORS[error]}
          </AppText>
        ) : null}
        <Button label={busy ? STR.signingIn : STR.signIn} disabled={!canSubmit} onPress={submit} />
        <AppText variant="bodySmall" tone="ink2" center>
          {STR.contactAdmin}
        </AppText>
      </View>
    </Screen>
  )
}
