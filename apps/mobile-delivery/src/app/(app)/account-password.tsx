import { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { AppText, Banner, Button, Screen, TextField } from '@/components/ui'
import { accountSecurity } from '@/i18n/accountSecurity'
import { changePassword } from '@/lib/auth'
import { space } from '@/theme'

/** Voluntary password change from the rider Account tab (POST /rider/auth/password). */
export default function AccountPasswordScreen() {
  const router = useRouter()
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'))

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const submit = async () => {
    if (busy) return
    setSuccess(false)
    if (current.length === 0) {
      setError(accountSecurity.password.errors.currentRequired)
      return
    }
    if (next.length < 8 || next.length > 72) {
      setError(accountSecurity.password.errors.lengthRange)
      return
    }
    if (next === current) {
      setError(accountSecurity.password.errors.sameAsCurrent)
      return
    }
    if (confirm !== next) {
      setError(accountSecurity.password.errors.mismatch)
      return
    }

    setBusy(true)
    setError(null)
    try {
      const result = await changePassword(current, next)
      if (result.ok) {
        setCurrent('')
        setNext('')
        setConfirm('')
        setSuccess(true)
      } else if (result.reason === 'wrong') {
        setError(accountSecurity.password.errors.invalidCurrent)
      } else if (result.reason === 'same') {
        setError(accountSecurity.password.errors.sameAsCurrent)
      } else if (result.reason === 'network') {
        setError(accountSecurity.common.network)
      } else {
        setError(accountSecurity.common.unknown)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button
            label={busy ? accountSecurity.password.submitting : accountSecurity.password.submit}
            disabled={busy}
            onPress={() => void submit()}
          />
          <Button label={accountSecurity.common.back} variant="secondary" disabled={busy} onPress={goBack} />
        </>
      }
    >
      <View style={{ gap: space.lg }}>
        <AppText variant="largeHeading" accessibilityRole="header">
          {accountSecurity.password.title}
        </AppText>
        <Banner kind="info" text={accountSecurity.password.note} />

        {success ? (
          <View style={{ gap: space.md }}>
            <Banner kind="info" text={accountSecurity.password.success} />
            <Button label={accountSecurity.password.doneBack} variant="secondary" onPress={goBack} />
          </View>
        ) : null}

        <View style={{ gap: space.md }}>
          <TextField
            label={accountSecurity.password.current}
            ltr
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            value={current}
            onChangeText={setCurrent}
            disabled={busy}
          />
          <View style={{ gap: space.xs }}>
            <TextField
              label={accountSecurity.password.next}
              ltr
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              value={next}
              onChangeText={setNext}
              disabled={busy}
            />
            <AppText variant="caption" tone="ink2">
              {accountSecurity.password.helper}
            </AppText>
          </View>
          <TextField
            label={accountSecurity.password.confirm}
            ltr
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={confirm}
            onChangeText={setConfirm}
            disabled={busy}
            onSubmitEditing={() => void submit()}
          />
        </View>

        {error ? <Banner kind="danger" text={error} /> : null}
      </View>
    </Screen>
  )
}
