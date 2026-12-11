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
  type TextColor,
} from '@/components/ui'
import { useMyTransfers, useTransferAction } from '@/hooks/useTransfers'
import { COOLING_OFF_HOURS, transferError, transferView, type TransferTone } from '@/lib/ownerTransfers'
import { space } from '@/theme'

const TONE_COLOR: Record<TransferTone, TextColor> = {
  wait: 'info',
  action: 'warning',
  good: 'success',
  muted: 'ink3',
}

type Pending = { kind: 'accept' | 'object' | 'cancel'; transfer: MyTransfer } | null

/**
 * A card per open ownership transfer (P2.9), with what the person can do:
 * accept or object when it is offered to them, object during the waiting
 * period, cancel their own offer. Shows nothing when there are none.
 */
export function TransferCards() {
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
          <Surface key={t.id} style={styles.card} accessibilityLabel={`${name}: ${view.label}`}>
            <AppText variant="headline">{name}</AppText>
            <AppText variant="label" color={TONE_COLOR[view.tone]}>
              {view.label}
            </AppText>
            {t.otherPartyPhoneMasked ? (
              <AppText variant="callout" color="ink2">
                {t.direction === 'incoming' ? 'من: ' : 'إلى: '}
                <AppText variant="callout" color="ink2" style={styles.ltr}>
                  {t.otherPartyPhoneMasked}
                </AppText>
              </AppText>
            ) : null}
            <AppText variant="callout" color="ink2">
              {view.helper}
            </AppText>
            {t.reason && t.status === 'DISPUTED' ? (
              <AppText variant="caption" color="ink2">{`السبب: ${t.reason}`}</AppText>
            ) : null}
            {view.actions.length > 0 ? (
              <View style={styles.actions}>
                {view.actions.includes('accept') ? (
                  <Button label="أقبل" onPress={() => setPending({ kind: 'accept', transfer: t })} />
                ) : null}
                {view.actions.includes('object') ? (
                  <Button label="أعترض" variant="secondary" onPress={() => setPending({ kind: 'object', transfer: t })} />
                ) : null}
                {view.actions.includes('cancel') ? (
                  <Button label="الغي النقل" variant="secondary" onPress={() => setPending({ kind: 'cancel', transfer: t })} />
                ) : null}
              </View>
            ) : null}
          </Surface>
        )
      })}

      <ConfirmDialog
        visible={pending?.kind === 'accept'}
        title="تقبل ملكية المكان؟"
        message={`بعد ما تقبل، في مهلة انتظار ${COOLING_OFF_HOURS} ساعة. في المهلة دي أنت أو المالك الحالي تقدروا تعترضوا وتوقفوا النقل. بعدها الملكية بتنتقل لك لوحدها.`}
        confirmLabel="أقبل"
        cancelLabel="لأ"
        loading={act.isPending}
        onConfirm={run}
        onCancel={close}
      />
      <ConfirmDialog
        visible={pending?.kind === 'cancel'}
        title="تلغي النقل؟"
        message="النقل هيتقفل والملكية تفضل زي ما هي."
        confirmLabel="الغي النقل"
        cancelLabel="لأ"
        destructive
        loading={act.isPending}
        onConfirm={run}
        onCancel={close}
      />
      <Sheet visible={pending?.kind === 'object'} onClose={close} title="اعتراض على النقل">
        <View style={styles.sheet}>
          <AppText variant="callout" color="ink2">
            فريق حواليك هيراجع اعتراضك ويقرر. الملكية مش هتتغير لحد ما يقرر.
          </AppText>
          <TextField label="سبب الاعتراض" value={reason} onChangeText={setReason} multiline maxLength={500} />
          <Button label="ابعت الاعتراض" loading={act.isPending} disabled={!reason.trim()} onPress={run} />
        </View>
      </Sheet>
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: space.lg },
  card: { padding: space.lg, gap: space.sm },
  actions: { gap: space.sm, marginTop: space.sm },
  sheet: { gap: space.md, padding: space.lg },
  ltr: { writingDirection: 'ltr' },
})
