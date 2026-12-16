import { useState } from 'react'
import { View } from 'react-native'
import { AppText, Banner, Button, Screen, TextField } from '@/components/ui'
import { changePassword, logout, type PasswordFailure } from '@/lib/auth'
import { useDeliveryStrings } from '@/i18n/delivery'
import { space } from '@/theme'

/** First sign-in: shown before anything else until the rider picks their own password. */
export default function ChangePasswordScreen() {
  const s = useDeliveryStrings()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = current.length > 0 && next.length > 0 && confirm.length > 0 && !busy

  const submit = async () => {
    if (!canSubmit) return
    if (next.length < 8 || next.length > 72) return setError(s.passwordLength)
    if (next !== confirm) return setError(s.passwordMismatch)
    setBusy(true)
    setError(null)
    try {
      // Success flips mustChangePassword; the root layout then shows the app.
      const result = await changePassword(current, next)
      if (!result.ok) {
        const errors: Record<PasswordFailure, string> = {
          wrong: s.passwordWrong,
          same: s.passwordSame,
          network: s.signInErrors.network,
          unknown: s.signInErrors.unknown,
        }
        setError(errors[result.reason])
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button label={busy ? s.saving : s.save} disabled={!canSubmit} onPress={submit} />
          <Button label={s.signOut} variant="text" onPress={() => void logout()} />
        </>
      }
    >
      <View style={{ gap: space.xl, paddingTop: space.xl }}>
        <View style={{ gap: space.sm }}>
          <AppText variant="largeHeading">{s.changePasswordTitle}</AppText>
          <AppText variant="bodyLarge" tone="ink2">
            {s.changePasswordHint}
          </AppText>
        </View>
        <View style={{ gap: space.lg }}>
          <TextField label={s.currentPassword} secureTextEntry value={current} onChangeText={setCurrent} disabled={busy} />
          <TextField label={s.newPassword} secureTextEntry value={next} onChangeText={setNext} disabled={busy} />
          <TextField
            label={s.confirmPassword}
            secureTextEntry
            value={confirm}
            onChangeText={setConfirm}
            disabled={busy}
            onSubmitEditing={submit}
          />
        </View>
        {error ? <Banner kind="danger" text={error} /> : null}
        <AppText variant="body" tone="ink2" center>
          {s.contactAdmin}
        </AppText>
      </View>
    </Screen>
  )
}
