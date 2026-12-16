import { useState } from 'react'
import { I18nManager, Pressable, ScrollView, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { accountErrorCode, changePassword } from '@hawaleak/api-client'
import { space, useTheme } from '@/theme'
import { AppText, Banner, Button, TextField } from '@/components/ui'
import { accountSecurity } from '@/i18n/accountSecurity'
import { api } from '@/lib/auth'
import { useTabBarClearance } from '@/lib/useTabBarClearance'

/** Change password (POST /account/password, ADR-062): revokes other sessions, keeps this device signed in. */
export default function ChangePasswordScreen() {
  const { colors } = useTheme()
  const router = useRouter()
  const clearance = useTabBarClearance()
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'))

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const submit = async () => {
    if (busy) return
    setSuccess(null)
    if (currentPassword.length === 0) {
      setError(accountSecurity.password.errors.currentRequired)
      return
    }
    if (newPassword.length < 8 || newPassword.length > 72) {
      setError(accountSecurity.password.errors.lengthRange)
      return
    }
    if (newPassword === currentPassword) {
      setError(accountSecurity.password.errors.sameAsCurrent)
      return
    }
    if (confirmPassword !== newPassword) {
      setError(accountSecurity.password.errors.mismatch)
      return
    }

    setBusy(true)
    setError(null)
    try {
      const result = await changePassword(api, { currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccess(
        result.sessionsRevoked === 0
          ? accountSecurity.password.successNoOthers
          : accountSecurity.password.successRevoked({ count: result.sessionsRevoked }),
      )
    } catch (e) {
      const code = accountErrorCode(e)
      if (code === 'INVALID_PASSWORD') {
        setError(accountSecurity.password.errors.invalidCurrent)
      } else if (code === 'PASSWORD_UNCHANGED') {
        setError(accountSecurity.password.errors.sameAsCurrent)
      } else if (code === 'INTERNAL_ACCOUNT') {
        setError(accountSecurity.common.internalAccount)
      } else if (isAxiosError(e)) {
        if (!e.response) setError(accountSecurity.common.network)
        else if (e.response.status === 429) setError(accountSecurity.common.throttled)
        else setError(accountSecurity.common.unknown)
      } else {
        setError(accountSecurity.common.unknown)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        paddingBottom: clearance,
        gap: space.lg,
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accountSecurity.common.back}
        onPress={goBack}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.xs,
          paddingVertical: space.sm,
          alignSelf: 'flex-start',
        }}
      >
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          size={20}
          color={colors.brandText}
        />
        <AppText variant="label" tone="brand">
          {accountSecurity.common.back}
        </AppText>
      </Pressable>

      <AppText variant="title" accessibilityRole="header">
        {accountSecurity.password.title}
      </AppText>

      <Banner variant="info" message={accountSecurity.password.note} />

      {success ? (
        <View style={{ gap: space.md }}>
          <Banner variant="success" message={success} />
          <Button
            label={accountSecurity.password.doneBack}
            variant="secondary"
            onPress={goBack}
          />
        </View>
      ) : null}

      <View style={{ gap: space.md }}>
        <TextField
          label={accountSecurity.password.current}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          editable={!busy}
        />
        <View style={{ gap: space.xs }}>
          <TextField
            label={accountSecurity.password.next}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            value={newPassword}
            onChangeText={setNewPassword}
            editable={!busy}
          />
          <AppText variant="caption" tone="ink3">
            {accountSecurity.password.helper}
          </AppText>
        </View>
        <TextField
          label={accountSecurity.password.confirm}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          editable={!busy}
          onSubmitEditing={() => void submit()}
        />
      </View>

      {error ? <Banner variant="warning" message={error} /> : null}

      <Button
        label={busy ? accountSecurity.password.submitting : accountSecurity.password.submit}
        loading={busy}
        onPress={() => void submit()}
      />
    </ScrollView>
  )
}
