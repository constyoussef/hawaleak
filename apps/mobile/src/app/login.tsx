import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { AppText, Banner, Button, TextField } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { api } from '@/lib/api'
import { isStaff, useAuthStore, type AuthUser } from '@/store/useAuthStore'
import { space, useThemedStyles, type Theme } from '@/theme'

type LoginResponse = { data: { accessToken: string; user: AuthUser } }

/** Staff sign-in (field collection). Owners will sign in here too later. */
export default function LoginScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const setSession = useAuthStore((s) => s.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.post<LoginResponse>('/auth/login', {
        email: email.trim(),
        password,
      })
      if (!isStaff(data.data.user)) throw new Error('not-staff')
      await setSession(data.data.accessToken, data.data.user)
      router.replace('/staff/add')
    } catch (e) {
      const status = isAxiosError(e) ? e.response?.status : undefined
      setError(
        status === 401 || status === 403 || (e as Error).message === 'not-staff'
          ? 'البريد أو كلمة المرور غير صحيحة، أو الحساب مش من فريق العمل.'
          : 'تعذر الاتصال بالخادم. تأكد من الإنترنت وحاول تاني.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenSafeArea bottom>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.fill}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.heading}>
              <AppText variant="largeTitle" accessibilityRole="header">
                دخول فريق العمل
              </AppText>
              <AppText variant="callout" color="ink2">
                لإضافة الأماكن وتعديلها من الشارع.
              </AppText>
            </View>
            <TextField
              label="البريد الإلكتروني"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              ltr
              value={email}
              onChangeText={setEmail}
            />
            <TextField
              label="كلمة المرور"
              secureTextEntry
              textContentType="password"
              ltr
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
            />
            {error ? <Banner variant="warning" message={error} /> : null}
            <Button
              label="دخول"
              size="lg"
              fullWidth
              loading={busy}
              disabled={!email || !password}
              onPress={submit}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    fill: { flex: 1 },
    content: { flexGrow: 1, justifyContent: 'center', padding: space.lg, gap: space.lg },
    heading: { gap: space.xs, marginBottom: space.sm },
  })
