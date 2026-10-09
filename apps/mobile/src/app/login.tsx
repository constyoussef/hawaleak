import { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { WashBackground, Glass } from '@/components/glass'
import { api } from '@/lib/api'
import { isStaff, useAuthStore, type AuthUser } from '@/store/useAuthStore'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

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
      const { data } = await api.post<LoginResponse>('/auth/login', { email: email.trim(), password })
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
    <WashBackground>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.center}>
        <Glass level="thick" radius={24} style={styles.card}>
          <View style={styles.inner}>
            <Text style={styles.title}>دخول فريق العمل</Text>
            <Text style={styles.hint}>لإضافة الأماكن وتعديلها من الشارع.</Text>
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
            {error && <Text style={styles.error}>{error}</Text>}
            <TouchableOpacity
              style={[styles.button, (!email || !password || busy) && styles.buttonDisabled]}
              disabled={!email || !password || busy}
              onPress={submit}
              activeOpacity={0.85}
            >
              {busy ? <ActivityIndicator color={colors.onBrand} /> : <Text style={styles.buttonText}>دخول</Text>}
            </TouchableOpacity>
          </View>
        </Glass>
      </KeyboardAvoidingView>
    </WashBackground>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    center: { flex: 1, justifyContent: 'center', padding: 20 },
    card: {},
    inner: { padding: 20, gap: 12 },
    title: { color: t.colors.ink, fontSize: 22, fontWeight: '800' },
    hint: { color: t.colors.ink2, fontSize: 13 },
    input: {
      height: 50,
      borderRadius: 14,
      paddingHorizontal: 14,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      color: t.colors.ink,
      fontSize: 16,
      textAlign: 'right',
    },
    error: { color: t.colors.danger, fontSize: 13 },
    button: {
      height: 52,
      borderRadius: 26,
      backgroundColor: t.colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: t.colors.onBrand, fontSize: 17, fontWeight: '800' },
  })
