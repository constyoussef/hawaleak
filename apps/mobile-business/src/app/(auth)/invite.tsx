import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'
import { AppText, Button, TextField } from '@/components/ui'
import { ShopSign } from '@/components/shop/ShopSign'
import { Stage } from '@/components/shop/Stage'
import { acceptInvite, type InviteFailure } from '@/lib/auth'
import { getBusinessAuth, useBusinessAuth } from '@/i18n/businessAuth'

export const INVITE_TEXT = getBusinessAuth('ar').invite

/** Join a business with an invite code (POST /auth/invite/accept). */
export default function Invite() {
  const { colors } = useTheme()
  const auth = useBusinessAuth()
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
          <ShopSign name={auth.invite.title} subtitle={auth.brandName} lit />
        </Stage>
      </View>
      <View style={{ paddingHorizontal: space.xxl, gap: space.lg }}>
        <AppText variant="bodySmall" tone="ink2" center>
          {auth.invite.intro}
        </AppText>
        <View style={{ gap: space.md }}>
          <TextField
            label={auth.invite.code}
            autoCapitalize="characters"
            autoCorrect={false}
            value={code}
            onChangeText={setCode}
            editable={!busy}
          />
          <TextField
            label={auth.invite.phone}
            ltr
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phone}
            onChangeText={setPhone}
            editable={!busy}
          />
          <TextField
            label={auth.invite.password}
            ltr
            secureTextEntry
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            editable={!busy}
            onSubmitEditing={submit}
          />
          <AppText variant="caption" tone="ink3">
            {auth.invite.accountHint}
          </AppText>
        </View>
        {error ? (
          <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
            {auth.inviteErrors[error]}
          </AppText>
        ) : null}
        <Button label={busy ? auth.invite.busy : auth.invite.submit} disabled={!canSubmit} onPress={submit} />
        <Button
          label={auth.invite.back}
          variant="secondary"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
        />
      </View>
    </ScrollView>
  )
}
