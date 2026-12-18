import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog, ListRow } from '@/components/ui'
import { useAccountStrings } from '@/i18n/account'
import { logout } from '@/lib/api'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { RowIcon } from './RowIcon'

/** The sign-out row (destructive, no card of its own: it sits in the account group), shown only when signed in; asks first. */
export function LogoutRow() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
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
      <ListRow
        compact
        leading={<RowIcon name="log-out-outline" tone="danger" />}
        title={t.row}
        destructive
        accessibilityLabel={t.row}
        onPress={() => setConfirming(true)}
      />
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

