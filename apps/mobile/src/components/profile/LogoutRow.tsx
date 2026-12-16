import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog, ListRow } from '@/components/ui'
import { useAccountStrings } from '@/i18n/account'
import { logout } from '@/lib/api'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { radius, useThemedStyles, type Theme } from '@/theme'
import { RowIcon } from './RowIcon'

/** The one sign-out row (destructive), shown only when signed in; asks first. */
export function LogoutRow() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  const styles = useThemedStyles(makeStyles)
  const [confirming, setConfirming] = useState(false)
  const t = useAccountStrings().signOut

  if (!user) return null

  const signOut = async () => {
    setConfirming(false)
    await logout()
    // Same as the old owner "خروج": drop cached owner data.
    if (canClaim(user)) qc.removeQueries({ queryKey: ['owner'] })
  }

  return (
    <>
      <View style={styles.card}>
        <ListRow
          leading={<RowIcon name="log-out-outline" tone="danger" />}
          title={t.row}
          destructive
          accessibilityLabel={t.row}
          onPress={() => setConfirming(true)}
        />
      </View>
      <ConfirmDialog
        visible={confirming}
        title={t.confirmTitle}
        message={t.confirmMessage}
        confirmLabel={t.confirm}
        cancelLabel={t.cancel}
        destructive
        onConfirm={signOut}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: t.colors.separator,
      overflow: 'hidden',
    },
  })
