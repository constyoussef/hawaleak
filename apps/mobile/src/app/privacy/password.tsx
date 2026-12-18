import { useEffect, useRef, useState } from 'react'
import {
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type TextInput,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { AppText, Banner, Button, IconButton, TextField, useToast } from '@/components/ui'
import { useAccountSecurityStrings } from '@/i18n/accountSecurity'
import { changePassword, extractAccountError } from '@/lib/account'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { space, useThemedStyles, type Theme } from '@/theme'


export default function ChangePasswordScreen() {
  const sec = useAccountSecurityStrings()
  const s = sec.changePassword
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const user = useAuthStore((st) => st.user)
  const allowed = canClaim(user)

  const newRef = useRef<TextInput>(null)
  const confirmRef = useRef<TextInput>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [currentError, setCurrentError] = useState<string | undefined>()
  const [newError, setNewError] = useState<string | undefined>()
  const [confirmError, setConfirmError] = useState<string | undefined>()
  const [bannerError, setBannerError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!allowed) router.back()
  }, [allowed, router])

  if (!allowed) return null

  const validate = () => {
    let ok = true
    setCurrentError(undefined)
    setNewError(undefined)
    setConfirmError(undefined)
    setBannerError(undefined)

    if (!currentPassword) {
      setCurrentError(s.errors.required)
      ok = false
    }
    if (!newPassword) {
      setNewError(s.errors.required)
      ok = false
    } else if (newPassword.length < 8) {
      setNewError(s.errors.tooShort)
      ok = false
    } else if (currentPassword && newPassword === currentPassword) {
      setNewError(s.errors.sameAsCurrent)
      ok = false
    }
    if (!confirmPassword) {
      setConfirmError(s.errors.required)
      ok = false
    } else if (newPassword && confirmPassword !== newPassword) {
      setConfirmError(s.errors.mismatch)
      ok = false
    }
    return ok
  }

  const onSubmit = async () => {
    if (submitting || !validate()) return
    setSubmitting(true)
    try {
      const { sessionsRevoked } = await changePassword({
        currentPassword,
        newPassword,
      })
      toast.show(
        sessionsRevoked > 0
          ? s.successRevokedOthers({ n: sessionsRevoked })
          : s.successOnlyThisDevice,
      )
      router.back()
    } catch (err) {
      const { status, code } = extractAccountError(err)
      if (code === 'INVALID_PASSWORD') {
        setCurrentError(s.errors.invalidPassword)
      } else if (code === 'PASSWORD_UNCHANGED') {
        setNewError(s.errors.passwordUnchanged)
      } else if (code === 'INTERNAL_ACCOUNT') {
        setBannerError(s.errors.internalAccount)
      } else if (status === 429) {
        setBannerError(s.errors.rateLimited)
      } else {
        setBannerError(s.errors.generic)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <View style={styles.bar}>
          <IconButton
            icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel={sec.back}
            onPress={() => router.back()}
          />
          <AppText variant="largeHeading" accessibilityRole="header" style={styles.title}>
            {s.title}
          </AppText>
        </View>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
            showsVerticalScrollIndicator={false}
          >
            <AppText variant="bodySmall" color="ink2">
              {s.subtitle}
            </AppText>

            {bannerError ? <Banner variant="warning" message={bannerError} /> : null}

            <TextField
              label={s.currentLabel}
              value={currentPassword}
              onChangeText={(v) => {
                setCurrentPassword(v)
                if (currentError) setCurrentError(undefined)
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              returnKeyType="next"
              onSubmitEditing={() => newRef.current?.focus()}
              error={currentError}
              editable={!submitting}
            />

            <TextField
              ref={newRef}
              label={s.newLabel}
              value={newPassword}
              onChangeText={(v) => {
                setNewPassword(v)
                if (newError) setNewError(undefined)
              }}
              helper={s.minLengthHelper}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              error={newError}
              editable={!submitting}
            />

            <TextField
              ref={confirmRef}
              label={s.confirmLabel}
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v)
                if (confirmError) setConfirmError(undefined)
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              returnKeyType="done"
              onSubmitEditing={onSubmit}
              error={confirmError}
              editable={!submitting}
            />

            <Button
              label={s.submit}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              onPress={onSubmit}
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
    flex: { flex: 1 },
    bar: {
      alignItems: 'flex-start',
      gap: space.xs,
      paddingHorizontal: space.md,
      paddingTop: space.sm,
      paddingBottom: space.sm,
    },
    title: { alignSelf: 'stretch', paddingHorizontal: space.xs },
    content: {
      paddingHorizontal: space.xl,
      paddingTop: space.md,
      gap: space.lg,
    },
  })
