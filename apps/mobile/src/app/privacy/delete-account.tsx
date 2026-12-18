import { useEffect, useState } from 'react'
import {
  I18nManager,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import {
  AppText,
  Banner,
  Button,
  ConfirmDialog,
  IconButton,
  TextField,
  useToast,
} from '@/components/ui'
import { useAccountSecurityStrings } from '@/i18n/accountSecurity'
import { deleteAccount, extractAccountError } from '@/lib/account'
import { whatsappUrl } from '@/lib/contact'
import { SUPPORT_WHATSAPP } from '@/lib/support'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { radius, space, useThemedStyles, type Theme } from '@/theme'


interface BannerState {
  message: string
  supportAction?: boolean
}

export default function DeleteAccountScreen() {
  const sec = useAccountSecurityStrings()
  const s = sec.deleteAccount
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const qc = useQueryClient()
  const toast = useToast()
  const user = useAuthStore((st) => st.user)
  const allowed = canClaim(user)

  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | undefined>()
  const [banner, setBanner] = useState<BannerState | undefined>()
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!allowed) router.back()
  }, [allowed, router])

  if (!allowed) return null

  const openConfirm = () => {
    setBanner(undefined)
    if (!password) {
      setPasswordError(s.errors.required)
      return
    }
    setPasswordError(undefined)
    setConfirming(true)
  }

  const onConfirmDelete = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await deleteAccount(password)
      setConfirming(false)
      await useAuthStore.getState().signOut()
      qc.removeQueries({ queryKey: ['owner'] })
      toast.show(s.deletedToast)
      router.replace('/(tabs)/profile')
    } catch (err) {
      setConfirming(false)
      const { status, code, businesses } = extractAccountError(err)
      if (code === 'INVALID_PASSWORD') {
        setPasswordError(s.errors.invalidPassword)
      } else if (code === 'INTERNAL_ACCOUNT') {
        setBanner({ message: s.errors.internalAccount })
      } else if (code === 'SOLE_OWNER') {
        const names = (businesses ?? []).map((b) => b.name).join(s.listSeparator)
        const anySuspended = (businesses ?? []).some((b) => b.status === 'SUSPENDED')
        setBanner({
          message: anySuspended
            ? s.errors.soleOwnerSuspended({ names })
            : s.errors.soleOwnerActive({ names }),
          supportAction: anySuspended && !!SUPPORT_WHATSAPP,
        })
      } else if (code === 'ACTIVE_DELIVERY') {
        setBanner({ message: s.errors.activeDelivery })
      } else if (code === 'UNSETTLED_BALANCE') {
        setBanner({ message: s.errors.unsettledBalance, supportAction: !!SUPPORT_WHATSAPP })
      } else if (status === 429) {
        setBanner({ message: s.errors.rateLimited })
      } else {
        setBanner({ message: s.errors.generic })
      }
    } finally {
      setSubmitting(false)
    }
  }

  const consequences = [
    s.consequences.profileCleared,
    s.consequences.sessionsEnded,
    s.consequences.requestsCancelled,
    s.consequences.savedStaysLocal,
  ]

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
            <Banner variant="warning" message={s.intro} />

            <View style={styles.card}>
              <AppText variant="label" color="ink">
                {s.consequencesTitle}
              </AppText>
              <View style={styles.bullets}>
                {consequences.map((line) => (
                  <AppText key={line} variant="bodySmall" color="ink2">
                    {`• ${line}`}
                  </AppText>
                ))}
              </View>
            </View>

            {banner ? (
              <Banner
                variant="warning"
                message={banner.message}
                action={
                  banner.supportAction && SUPPORT_WHATSAPP
                    ? {
                        label: s.contactSupport,
                        onPress: () =>
                          void Linking.openURL(whatsappUrl(SUPPORT_WHATSAPP)).catch(() => undefined),
                      }
                    : undefined
                }
              />
            ) : null}

            <TextField
              label={s.passwordLabel}
              placeholder={s.passwordPlaceholder}
              value={password}
              onChangeText={(v) => {
                setPassword(v)
                if (passwordError) setPasswordError(undefined)
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={openConfirm}
              error={passwordError}
              editable={!submitting}
            />

            <Button
              label={s.submitButton}
              variant="destructive"
              size="lg"
              fullWidth
              loading={submitting}
              onPress={openConfirm}
            />
          </ScrollView>
        </KeyboardAvoidingView>

        <ConfirmDialog
          visible={confirming}
          title={s.confirmTitle}
          message={s.confirmMessage}
          confirmLabel={s.confirmAction}
          cancelLabel={s.cancelAction}
          destructive
          loading={submitting}
          onConfirm={onConfirmDelete}
          onCancel={() => {
            if (!submitting) setConfirming(false)
          }}
        />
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
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: t.colors.separator,
      padding: space.lg,
      gap: space.sm,
    },
    bullets: { gap: space.xs + 2 },
  })
