import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { AppText, Surface } from '@/components/ui'
import { api } from '@/lib/api'
import { isStaff, useAuthStore, type AuthUser } from '@/store/useAuthStore'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

type LoginResponse = { data: { accessToken: string; user: AuthUser } }

/** Staff sign-in (field collection). Owners will sign in here too later. */
export default function LoginScreen() {
  const { colors } = useTheme()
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
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.center}
      >
        <Surface variant="raised" radius={radius.xl}>
          <View style={styles.inner}>
            <AppText variant="title">دخول فريق العمل</AppText>
            <AppText variant="caption" color="ink2">
              لإضافة الأماكن وتعديلها من الشارع.
            </AppText>
            <TextInput
              style={styles.input}
              placeholder="البريد الإلكتروني"
              placeholderTextColor={colors.ink3}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="كلمة المرور"
              placeholderTextColor={colors.ink3}
              secureTextEntry
              textContentType="password"
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
            />
            {error && (
              <AppText variant="caption" color="danger">
                {error}
              </AppText>
            )}
            <TouchableOpacity
              style={[
                styles.button,
                (!email || !password || busy) && styles.buttonDisabled,
              ]}
              disabled={!email || !password || busy}
              onPress={submit}
              activeOpacity={0.85}
            >
              {busy ? (
                <ActivityIndicator color={colors.onBrand} />
              ) : (
                <AppText variant="headline" color="onBrand">
                  دخول
                </AppText>
              )}
            </TouchableOpacity>
          </View>
        </Surface>
      </KeyboardAvoidingView>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    center: { flex: 1, justifyContent: 'center', padding: space.xl },
    inner: { padding: space.xl, gap: space.md },
    input: {
      ...typeScale.body,
      height: 50,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      color: t.colors.ink,
      textAlign: 'right',
    },
    button: {
      height: 52,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: space.xs,
    },
    buttonDisabled: { opacity: 0.5 },
  })
