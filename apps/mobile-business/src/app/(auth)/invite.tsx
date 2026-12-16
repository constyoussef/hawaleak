import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'
import { AppText, Button, TextField } from '@/components/ui'
import { ShopSign } from '@/components/shop/ShopSign'
import { Stage } from '@/components/shop/Stage'
import { acceptInvite, INVITE_ERRORS, type InviteFailure } from '@/lib/auth'

export const INVITE_TEXT = {
  title: 'عندي كود دعوة',
  intro: 'ادخل الكود اللي صاحب النشاط بعتهولك، ورقم موبايلك وكلمة سر.',
  accountHint: 'لو عندك حساب في حواليك بالفعل، استخدم نفس كلمة سرك. لو لأ، كلمة السر دي هتبقى كلمة سر حسابك الجديد (8 حروف على الأقل).',
  code: 'كود الدعوة',
  phone: 'رقم الموبايل',
  password: 'كلمة السر',
  submit: 'انضم للنشاط',
  busy: 'جاري الانضمام…',
  back: 'رجوع لتسجيل الدخول',
} as const

/** Join a business with an invite code (POST /auth/invite/accept). */
export default function Invite() {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<InviteFailure | null>(null)

  const canSubmit = code.trim().length > 0 && phone.trim().length > 0 && password.length >= 8 && !busy

  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      const result = await acceptInvite(code, phone, password)
      // Success flips the session store; the root layout then routes into the app.
      if (!result.ok) setError(result.reason)
    } finally {
      setBusy(false)
    }
  }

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
      <View style={{ paddingTop: insets.top }}>
        <Stage lit>
          <ShopSign name={INVITE_TEXT.title} subtitle="حواليك بيزنس" lit />
        </Stage>
      </View>
      <View style={{ paddingHorizontal: space.xxl, gap: space.lg }}>
      <AppText variant="bodySmall" tone="ink2" center>
        {INVITE_TEXT.intro}
      </AppText>
      <View style={{ gap: space.md }}>
        <TextField
          label={INVITE_TEXT.code}
          autoCapitalize="characters"
          autoCorrect={false}
          value={code}
          onChangeText={setCode}
          editable={!busy}
        />
        <TextField
          label={INVITE_TEXT.phone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={phone}
          onChangeText={setPhone}
          editable={!busy}
        />
        <TextField
          label={INVITE_TEXT.password}
          secureTextEntry
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          editable={!busy}
          onSubmitEditing={submit}
        />
        <AppText variant="caption" tone="ink3">
          {INVITE_TEXT.accountHint}
        </AppText>
      </View>
      {error ? (
        <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
          {INVITE_ERRORS[error]}
        </AppText>
      ) : null}
      <Button label={busy ? INVITE_TEXT.busy : INVITE_TEXT.submit} disabled={!canSubmit} onPress={submit} />
      <Button label={INVITE_TEXT.back} variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))} />
      </View>
    </ScrollView>
  )
}
