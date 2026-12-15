import { useState } from 'react'
import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useQueryClient } from '@tanstack/react-query'
import { AppText, ConfirmDialog } from '@/components/ui'
import { logout } from '@/lib/api'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** The one sign-out row (destructive), shown only when signed in; asks first. */
export function LogoutRow() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const [confirming, setConfirming] = useState(false)

  if (!user) return null

  const signOut = async () => {
    setConfirming(false)
    await logout()
    // Same as the old owner "خروج": drop cached owner data.
    if (canClaim(user)) qc.removeQueries({ queryKey: ['owner'] })
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="تسجيل الخروج"
        onPress={() => setConfirming(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.disc}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
        </View>
        <AppText variant="headline" color="danger" style={styles.title}>
          تسجيل الخروج
        </AppText>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.ink3}
        />
      </Pressable>
      <ConfirmDialog
        visible={confirming}
        title="تسجيل الخروج؟"
        message="هتحتاج تدخل تاني عشان تفتح حسابك."
        confirmLabel="اخرج"
        cancelLabel="لأ"
        destructive
        onConfirm={signOut}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderRadius: radius.lg,
    },
    pressed: { backgroundColor: t.colors.surface2 },
    disc: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.dangerSoft,
    },
    title: { flex: 1 },
  })
