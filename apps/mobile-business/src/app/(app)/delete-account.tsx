import { useState } from 'react'
import { I18nManager, Linking, Pressable, ScrollView, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { isAxiosError } from 'axios'
import { accountErrorCode, deleteAccount, soleOwnerBusinesses } from '@hawaleak/api-client'
import type { SoleOwnerBusiness } from '@hawaleak/types'
import { space, useTheme } from '@/theme'
import { AppText, Banner, Button, ConfirmSheet, Surface, TextField } from '@/components/ui'
import { accountSecurity } from '@/i18n/accountSecurity'
import { supportWhatsappUrl } from '@/lib/account'
import { api, session } from '@/lib/auth'
import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useSessionStore } from '@/store/useSessionStore'

/**
 * Permanent account deletion (POST /account/delete, ADR-062).
 * Handles sole-owner blocks (ACTIVE/DRAFT -> team/archive, SUSPENDED -> support)
 * and rider blocks (Decision D -> support) directly from API error codes.
 */
export default function DeleteAccountScreen() {
  const { colors } = useTheme()
  const router = useRouter()
  const clearance = useTabBarClearance()
  const items = useBusinessStore((s) => s.items)
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'))

  const localOwnerBlocking = items.some(
    (m) => m.role === 'OWNER' && m.business.status !== 'ARCHIVED',
  )

  const [password, setPassword] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blocking, setBlocking] = useState<SoleOwnerBusiness[]>([])
  const [riderBlocked, setRiderBlocked] = useState(false)

  const openSupport = () => {
    Linking.openURL(supportWhatsappUrl()).catch(() =>
      setError(accountSecurity.common.whatsappFailed),
    )
  }

  const runDelete = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    setBlocking([])
    setRiderBlocked(false)
    try {
      await deleteAccount(api, { password })
      setConfirmOpen(false)
      await session.signOut()
      useSessionStore.setState({ status: 'signedOut', notice: 'deleted' })
    } catch (e) {
      setConfirmOpen(false)
      const code = accountErrorCode(e)
      if (code === 'SOLE_OWNER') {
        const list = soleOwnerBusinesses(e)
        if (list.length > 0) setBlocking(list)
        else setError(accountSecurity.delete.soleOwnerFallback)
      } else if (code === 'ACTIVE_DELIVERY') {
        setError(accountSecurity.delete.activeDelivery)
      } else if (code === 'UNSETTLED_BALANCE') {
        setError(accountSecurity.delete.unsettledBalance)
      } else if (code === 'RIDER_ACCOUNT') {
        setRiderBlocked(true)
      } else if (code === 'INVALID_PASSWORD') {
        setError(accountSecurity.delete.invalidPassword)
      } else if (code === 'INTERNAL_ACCOUNT') {
        setError(accountSecurity.common.internalAccount)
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

  const hasNonSuspendedBlock = blocking.some((b) => b.status !== 'SUSPENDED')
  const hasSuspendedBlock = blocking.some((b) => b.status === 'SUSPENDED')

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        paddingBottom: clearance,
        gap: space.lg,
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accountSecurity.common.back}
        onPress={goBack}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.xs,
          paddingVertical: space.sm,
          alignSelf: 'flex-start',
        }}
      >
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          size={20}
          color={colors.brandText}
        />
        <AppText variant="label" tone="brand">
          {accountSecurity.common.back}
        </AppText>
      </Pressable>

      <AppText variant="title" accessibilityRole="header">
        {accountSecurity.delete.title}
      </AppText>

      <Surface style={{ gap: space.sm }}>
        <AppText variant="headline">{accountSecurity.delete.summaryTitle}</AppText>
        <AppText variant="bodySmall" tone="ink2">
          {accountSecurity.delete.summaryLead}
        </AppText>
        <View style={{ gap: space.xs }}>
          <AppText variant="bodySmall" tone="ink2">
            {accountSecurity.delete.effects.permanent}
          </AppText>
          <AppText variant="bodySmall" tone="ink2">
            {accountSecurity.delete.effects.phoneFreed}
          </AppText>
          <AppText variant="bodySmall" tone="ink2">
            {accountSecurity.delete.effects.membershipsRemoved}
          </AppText>
          <AppText variant="bodySmall" tone="ink2">
            {accountSecurity.delete.effects.requestsClosed}
          </AppText>
          <AppText variant="bodySmall" tone="ink2">
            {accountSecurity.delete.effects.historyKept}
          </AppText>
        </View>
      </Surface>

      {localOwnerBlocking && blocking.length === 0 ? (
        <Banner variant="warning" message={accountSecurity.delete.localOwnerHint} />
      ) : null}

      {blocking.length > 0 ? (
        <Surface style={{ gap: space.md }}>
          <AppText variant="headline" tone="danger">
            {accountSecurity.delete.soleOwnerTitle}
          </AppText>
          {hasNonSuspendedBlock ? (
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.soleOwnerActiveHint}
            </AppText>
          ) : null}
          {hasSuspendedBlock ? (
            <AppText variant="bodySmall" tone="ink2">
              {accountSecurity.delete.soleOwnerSuspendedHint}
            </AppText>
          ) : null}
          <View style={{ gap: space.sm }}>
            {blocking.map((b) => (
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
                  {accountSecurity.delete.businessStatus[b.status]}
                </AppText>
              </View>
            ))}
          </View>
          {hasNonSuspendedBlock ? (
            <Button
              label={accountSecurity.delete.openTeam}
              variant="secondary"
              onPress={() => router.push('/team')}
            />
          ) : null}
          {hasSuspendedBlock ? (
            <Button
              label={accountSecurity.common.contactSupport}
              variant="secondary"
              onPress={openSupport}
            />
          ) : null}
        </Surface>
      ) : null}

      {riderBlocked ? (
        <Surface style={{ gap: space.md }}>
          <AppText variant="body" tone="danger">
            {accountSecurity.delete.riderAccount}
          </AppText>
          <Button
            label={accountSecurity.common.contactSupport}
            variant="secondary"
            onPress={openSupport}
          />
        </Surface>
      ) : null}

      <TextField
        label={accountSecurity.delete.passwordLabel}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        value={password}
        onChangeText={setPassword}
        editable={!busy}
      />

      {error ? <Banner variant="warning" message={error} /> : null}

      <Button
        label={accountSecurity.delete.submit}
        variant="danger"
        disabled={password.length === 0 || busy}
        onPress={() => {
          setError(null)
          setConfirmOpen(true)
        }}
      />

      <ConfirmSheet
        visible={confirmOpen}
        title={accountSecurity.delete.confirmTitle}
        message={accountSecurity.delete.confirmMessage}
        confirmLabel={accountSecurity.delete.confirmAction}
        cancelLabel={accountSecurity.common.cancel}
        destructive
        busy={busy}
        onConfirm={() => void runDelete()}
        onCancel={() => {
          if (!busy) setConfirmOpen(false)
        }}
      />
    </ScrollView>
  )
}
