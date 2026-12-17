import { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { accountErrorCode, deleteRiderAccount, soleOwnerBusinesses } from '@hawaleak/api-client'
import type { SoleOwnerBusiness } from '@hawaleak/types'
import { AppText, Banner, Button, Screen, SlideToConfirm, Surface, TextField } from '@/components/ui'
import { accountSecurity } from '@/i18n/accountSecurity'
import { api, session } from '@/lib/auth'
import { isRunActive } from '@/lib/run'
import { applyQueue, useRiderStore } from '@/store/useRiderStore'
import { useSessionStore } from '@/store/useSessionStore'
import { space } from '@/theme'

/**
 * Permanent rider account deletion (POST /rider/auth/delete, ADR-063 D1–D5).
 * SlideToConfirm + plain danger Button (delivery-plan §4.4 #5).
 */
export default function DeleteAccountScreen() {
  const router = useRouter()
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'))
  const serverTask = useRiderStore((s) => s.serverTask)
  const queue = useRiderStore((s) => s.queue)
  const activeRun = isRunActive(applyQueue(serverTask, queue))

  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blockingBusinesses, setBlockingBusinesses] = useState<SoleOwnerBusiness[]>([])

  const canConfirm = password.length > 0 && !busy

  const runDelete = async () => {
    if (!canConfirm) return
    setBusy(true)
    setError(null)
    setBlockingBusinesses([])
    try {
      await deleteRiderAccount(api, { password })
      await session.signOut()
      useSessionStore.setState({ status: 'signedOut', notice: 'deleted' })
    } catch (e) {
      const code = accountErrorCode(e)
      if (code === 'ACTIVE_DELIVERY') {
        setError(accountSecurity.delete.errors.activeDelivery)
      } else if (code === 'UNSETTLED_BALANCE') {
        setError(accountSecurity.delete.errors.unsettledBalance)
      } else if (code === 'SOLE_OWNER') {
        setBlockingBusinesses(soleOwnerBusinesses(e))
      } else if (code === 'INVALID_PASSWORD') {
        setError(accountSecurity.delete.errors.invalidPassword)
      } else if (isAxiosError(e)) {
        if (!e.response) setError(accountSecurity.common.network)
        else if (e.response.status === 429) setError(accountSecurity.common.throttled)
        else setError(accountSecurity.common.unknown)
      } else {
        setError(accountSecurity.common.unknown)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      footer={
        <>
          <SlideToConfirm
            label={accountSecurity.delete.slideConfirm}
            disabled={!canConfirm}
            onConfirm={() => void runDelete()}
          />
          <Button
            label={busy ? accountSecurity.delete.busyButton : accountSecurity.delete.confirmButton}
            variant="danger"
            disabled={!canConfirm}
            onPress={() => void runDelete()}
          />
          <Button label={accountSecurity.common.back} variant="secondary" disabled={busy} onPress={goBack} />
        </>
      }
    >
      <View style={{ gap: space.lg }}>
        <AppText variant="largeHeading" accessibilityRole="header">
          {accountSecurity.delete.title}
        </AppText>

        <Surface style={{ gap: space.sm }}>
          <AppText variant="sectionHeading">{accountSecurity.delete.summaryTitle}</AppText>
          <AppText variant="body" tone="ink2">
            {accountSecurity.delete.summaryLead}
          </AppText>
          <View style={{ gap: space.xs }}>
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.effects.permanent}
            </AppText>
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.effects.activeRunRule}
            </AppText>
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.effects.offersDeclined}
            </AppText>
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.effects.documentsRetention}
            </AppText>
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.effects.phoneFreed}
            </AppText>
          </View>
        </Surface>

        {activeRun ? <Banner kind="warn" text={accountSecurity.delete.activeRunHint} /> : null}

        {blockingBusinesses.length > 0 ? (
          <Surface style={{ gap: space.sm }}>
            <AppText variant="sectionHeading" tone="danger">
              {accountSecurity.delete.errors.soleOwnerTitle}
            </AppText>
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.errors.soleOwnerHint}
            </AppText>
            <View style={{ gap: space.xs }}>
              {blockingBusinesses.map((b) => (
                <View
                  key={b.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: space.sm,
                  }}
                >
                  <AppText variant="body" style={{ flex: 1 }}>
                    {b.name}
                  </AppText>
                  <AppText variant="bodySmall" tone={b.status === 'SUSPENDED' ? 'danger' : 'ink2'}>
                    {accountSecurity.delete.errors.businessStatus[b.status]}
                  </AppText>
                </View>
              ))}
            </View>
          </Surface>
        ) : null}

        <TextField
          label={accountSecurity.delete.passwordLabel}
          ltr
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          disabled={busy}
        />

        {error ? <Banner kind="danger" text={error} /> : null}
      </View>
    </Screen>
  )
}
