import { useState } from 'react'
import { Image, View } from 'react-native'
import { AppText, Banner, Button, Screen, TextField } from '@/components/ui'
import { SIGN_IN_ERRORS, signIn } from '@/lib/auth'
import { STR, type SignInFailure } from '@/lib/strings'
import { accountSecurity } from '@/i18n/accountSecurity'
import { space } from '@/theme'
import { useSessionStore } from '@/store/useSessionStore'

/** Phone + password sign-in for riders (POST /rider/auth/login). */
export default function SignInScreen() {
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
    <Screen
      footer={<Button label={busy ? STR.signingIn : STR.signIn} disabled={!canSubmit} onPress={submit} />}
    >
      <View style={{ gap: space.xl, paddingTop: space.xl }}>
        <View style={{ alignItems: 'center', gap: space.md }}>
          <Image
            source={require('../../../assets/icon.png')}
            accessibilityIgnoresInvertColors
            style={{ width: 96, height: 96, borderRadius: 24 }}
          />
          <AppText variant="largeHeading" center>
            {STR.appName}
          </AppText>
          <AppText variant="bodyLarge" tone="ink2" center>
            {STR.signInTagline}
          </AppText>
        </View>
        {notice === 'expired' ? <Banner text={STR.expired} /> : null}
        {notice === 'deleted' ? <Banner text={accountSecurity.signIn.accountDeleted} /> : null}
        <View style={{ gap: space.lg }}>
          <TextField
            label={STR.phone}
            ltr
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phone}
            onChangeText={setPhone}
            disabled={busy}
          />
          <TextField
            label={STR.password}
            ltr
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            disabled={busy}
            onSubmitEditing={submit}
          />
        </View>
        {error ? <Banner kind="danger" text={SIGN_IN_ERRORS[error]} /> : null}
        <AppText variant="body" tone="ink2" center>
          {STR.contactAdmin}
        </AppText>
      </View>
    </Screen>
  )
}
