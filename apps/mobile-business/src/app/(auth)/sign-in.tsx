import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radius, space, useTheme } from '@/theme'
import { AppText, Button, TextField } from '@/components/ui'
import { ShopSign } from '@/components/shop/ShopSign'
import { Stage } from '@/components/shop/Stage'
import {
  NO_BUSINESS_MESSAGE,
  SIGN_IN_ERRORS,
  signIn,
  type SignInFailure,
} from '@/lib/auth'
import { useSessionStore } from '@/store/useSessionStore'
import { currentVersionLabel } from '@/lib/appVersion'
import { accountSecurity } from '@/i18n/accountSecurity'

export const FORGOT_PASSWORD_MESSAGE =
  'مفيش استعادة لكلمة السر من التطبيق دلوقتي. كلّم الدعم على واتساب وهنساعدك.'

const EXPIRED_MESSAGE = 'انتهت جلستك. سجّل الدخول تاني.'

/** Phone + password sign-in for place owners (POST /auth/owner/login). */
export default function SignIn() {
  const { colors } = useTheme()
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
      ? NO_BUSINESS_MESSAGE
      : notice === 'expired'
        ? EXPIRED_MESSAGE
        : notice === 'deleted'
          ? accountSecurity.signIn.accountDeleted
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
          <ShopSign name="حواليك بيزنس" subtitle="محلك قدام الناس" lit />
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
          label="رقم الموبايل"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={phone}
          onChangeText={setPhone}
          editable={!busy}
        />
        <TextField
          label="كلمة السر"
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
          {SIGN_IN_ERRORS[error]}
        </AppText>
      ) : null}
      <Button
        label={busy ? 'جاري الدخول…' : 'تسجيل الدخول'}
        disabled={!canSubmit}
        onPress={submit}
      />
      <Button
        label="عندي كود دعوة"
        variant="secondary"
        onPress={() => router.push('/invite')}
      />
      <Button
        label="نسيت كلمة السر؟"
        variant="secondary"
        onPress={() => setShowForgot(true)}
      />
      {showForgot ? (
        <AppText variant="bodySmall" tone="ink2" center>
          {FORGOT_PASSWORD_MESSAGE}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="ink3" center>
        {currentVersionLabel()}
      </AppText>
      </View>
    </ScrollView>
  )
}
