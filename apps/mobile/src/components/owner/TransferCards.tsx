import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { MyTransfer } from '@hawaleak/types'
import {
  AppText,
  Banner,
  Button,
  ConfirmDialog,
  Sheet,
  Surface,
  TextField,
} from '@/components/ui'
import { ClaimPill } from './ClaimPill'
import { useMyTransfers, useTransferAction } from '@/hooks/useTransfers'
import { COOLING_OFF_HOURS, transferError, transferView } from '@/lib/ownerTransfers'
import { useOwnerStrings } from '@/i18n/owner'
import { radius, space } from '@/theme'

type Pending = { kind: 'accept' | 'object' | 'cancel'; transfer: MyTransfer } | null

/**
 * A card per open ownership transfer (P2.9), with what the person can do:
 * accept or object when it is offered to them, object during the waiting
 * period, cancel their own offer. Shows nothing when there are none.
 */
export function TransferCards() {
  const txt = useOwnerStrings()
  const transfers = useMyTransfers()
  const act = useTransferAction()
  const [pending, setPending] = useState<Pending>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const list = transfers.data ?? []
  if (list.length === 0) return null

  const close = () => {
    setPending(null)
    setReason('')
  }
  const run = () => {
    if (!pending) return
    setError(null)
    const call =
      pending.kind === 'object'
        ? { kind: 'object' as const, transfer: pending.transfer, reason: reason.trim() }
        : { kind: pending.kind, transfer: pending.transfer }
    act.mutate(call, {
      onSuccess: close,
      onError: (e) => {
        close()
        setError(transferError(e))
      },
    })
  }

  return (
    <View style={styles.list}>
      {error ? <Banner variant="warning" message={error} /> : null}
      {list.map((t) => {
        const view = transferView(t)
        const name = t.business.nameAr || t.business.name
        return (
          <Surface key={t.id} style={styles.card} accessibilityLabel={txt.transfers.cardA11y({ name, label: view.label })}>
            <AppText variant="headline">{name}</AppText>
            <ClaimPill tone={view.tone} label={view.label} />
            {t.otherPartyPhoneMasked ? (
              <AppText variant="bodyLarge" color="ink2">
                {t.direction === 'incoming' ? txt.transfers.fromPrefix : txt.transfers.toPrefix}
                <AppText variant="bodyLarge" color="ink2" style={styles.ltr}>
                  {t.otherPartyPhoneMasked}
                </AppText>
              </AppText>
            ) : null}
            <AppText variant="bodyLarge" color="ink2">
              {view.helper}
            </AppText>
            {t.reason && t.status === 'DISPUTED' ? (
              <AppText variant="caption" color="ink2">{txt.common.reasonLine({ reason: t.reason })}</AppText>
            ) : null}
            {view.actions.length > 0 ? (
              <View style={styles.actions}>
                {view.actions.includes('accept') ? (
                  <Button label={txt.transfers.acceptButton} onPress={() => setPending({ kind: 'accept', transfer: t })} />
                ) : null}
                {view.actions.includes('object') ? (
                  <Button label={txt.transfers.objectButton} variant="secondary" onPress={() => setPending({ kind: 'object', transfer: t })} />
                ) : null}
                {view.actions.includes('cancel') ? (
                  <Button label={txt.transfers.cancelButton} variant="plain" onPress={() => setPending({ kind: 'cancel', transfer: t })} />
                ) : null}
              </View>
            ) : null}
          </Surface>
        )
      })}

      <ConfirmDialog
        visible={pending?.kind === 'accept'}
        title={txt.transfers.acceptTitle}
        message={txt.transfers.acceptMessage({ hours: COOLING_OFF_HOURS })}
        confirmLabel={txt.transfers.acceptButton}
        cancelLabel={txt.common.no}
        loading={act.isPending}
        onConfirm={run}
        onCancel={close}
      />
      <ConfirmDialog
        visible={pending?.kind === 'cancel'}
        title={txt.transfers.cancelTitle}
        message={txt.transfers.cancelMessage}
        confirmLabel={txt.transfers.cancelButton}
        cancelLabel={txt.common.no}
        destructive
        loading={act.isPending}
        onConfirm={run}
        onCancel={close}
      />
      <Sheet visible={pending?.kind === 'object'} onClose={close} title={txt.transfers.objectSheetTitle}>
        <View style={styles.sheet}>
          <AppText variant="bodyLarge" color="ink2">
            {txt.transfers.objectSheetBody}
          </AppText>
          <TextField label={txt.transfers.objectReasonLabel} value={reason} onChangeText={setReason} multiline maxLength={500} />
          <Button label={txt.transfers.objectSubmitButton} loading={act.isPending} disabled={!reason.trim()} onPress={run} />
        </View>
      </Sheet>
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: space.lg },
  card: { padding: space.lg, gap: space.md, borderRadius: radius.xl },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  sheet: { gap: space.md, padding: space.lg },
  ltr: { writingDirection: 'ltr' },
})
