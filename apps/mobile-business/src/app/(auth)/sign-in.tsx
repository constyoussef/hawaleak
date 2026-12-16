import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocale } from '@hawaleak/i18n'
import { radius, space, useTheme } from '@/theme'
import { AppText, Button, TextField } from '@/components/ui'
import { ShopSign } from '@/components/shop/ShopSign'
import { Stage } from '@/components/shop/Stage'
import { signIn, type SignInFailure } from '@/lib/auth'
import { useSessionStore } from '@/store/useSessionStore'
import { currentVersionLabel } from '@/lib/appVersion'
import { useAccountSecurity } from '@/i18n/accountSecurity'
import { getBusinessAuth, useBusinessAuth } from '@/i18n/businessAuth'

export const FORGOT_PASSWORD_MESSAGE = getBusinessAuth('ar').signIn.forgotMessage

/** Phone + password sign-in for place owners (POST /auth/owner/login). */
export default function SignIn() {
  const { colors } = useTheme()
  const { locale } = useLocale()
  const auth = useBusinessAuth()
  const sec = useAccountSecurity()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const notice = useSessionStore((s) => s.notice)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<SignInFailure | null>(null)
  const [showForgot, setShowForgot] = useState(false)

  const canSubmit = phone.trim().length > 0 && password.length > 0 && !busy

  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      const result = await signIn(phone, password)
      // Success flips the session store; the root layout then routes into the app.
      if (!result.ok) setError(result.reason)
    } finally {
      setBusy(false)
    }
  }

  const noticeText =
    notice === 'noBusiness'
      ? auth.signInErrors.noBusiness
      : notice === 'expired'
        ? auth.signIn.expiredMessage
        : notice === 'deleted'
          ? sec.signIn.accountDeleted
          : null

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{
        flexGrow: 1,
        gap: space.lg,
        paddingBottom: insets.bottom + space.xxl,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ paddingTop: insets.top, gap: space.sm }}>
        <Stage lit>
          <ShopSign name={auth.brandName} subtitle={auth.brandSubtitle} lit />
        </Stage>
      </View>
      <View style={{ paddingHorizontal: space.xxl, gap: space.lg }}>
        {noticeText ? (
          <View
            accessibilityRole="alert"
            style={{
              backgroundColor: colors.surface2,
              borderRadius: radius.md,
              padding: space.lg,
            }}
          >
            <AppText variant="bodySmall">{noticeText}</AppText>
          </View>
        ) : null}
        <View style={{ gap: space.md }}>
          <TextField
            label={auth.signIn.phone}
            ltr
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phone}
            onChangeText={setPhone}
            editable={!busy}
          />
          <TextField
            label={auth.signIn.password}
            ltr
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            editable={!busy}
            onSubmitEditing={submit}
          />
        </View>
        {error && error !== 'noBusiness' ? (
          <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
            {auth.signInErrors[error]}
          </AppText>
        ) : null}
        <Button
          label={busy ? auth.signIn.submitting : auth.signIn.submit}
          disabled={!canSubmit}
          onPress={submit}
        />
        <Button
          label={auth.signIn.hasInvite}
          variant="secondary"
          onPress={() => router.push('/invite')}
        />
        <Button
          label={auth.signIn.forgotButton}
          variant="secondary"
          onPress={() => setShowForgot(true)}
        />
        {showForgot ? (
          <AppText variant="bodySmall" tone="ink2" center>
            {auth.signIn.forgotMessage}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="ink3" center>
          {currentVersionLabel(locale)}
        </AppText>
      </View>
    </ScrollView>
  )
}
