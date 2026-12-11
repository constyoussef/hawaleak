import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { MyBusiness } from '@hawaleak/types'
import {
  AppText,
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Surface,
  type TextColor,
} from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { TransferCards } from '@/components/owner/TransferCards'
import { useMyTransfers } from '@/hooks/useTransfers'
import { useMyClaims, useMyDrafts, useOnlineClaims, useWithdrawClaim } from '@/hooks/useClaims'
import {
  CLAIM_STATE,
  claimError,
  dateLabel,
  isOpenClaim,
  reasonText,
  retryAfter,
  type ClaimSummary,
  type ClaimTone,
} from '@/lib/ownerClaims'
import { space } from '@/theme'

const TONE_COLOR: Record<ClaimTone, TextColor> = {
  wait: 'info',
  action: 'warning',
  good: 'success',
  bad: 'danger',
  muted: 'ink3',
}

/** "طلباتي": the user's claims and draft businesses, each with its state and what they can do next. */
export default function RequestsScreen() {
  const router = useRouter()
  const enabled = useOnlineClaims()
  const claims = useMyClaims()
  const drafts = useMyDrafts()
  const withdraw = useWithdrawClaim()
  const transfers = useMyTransfers()
  const [confirming, setConfirming] = useState<ClaimSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (claims.isPending || drafts.isPending) return <ScreenSkeleton rows={3} />
  if (claims.isError || drafts.isError) {
    return (
      <View style={styles.pad}>
        <ErrorState
          onRetry={() => {
            claims.refetch()
            drafts.refetch()
          }}
        />
      </View>
    )
  }

  // Which draft business a place belongs to (a draft's review is a claim on its branch).
  const draftOfPlace = new Map<string, MyBusiness>()
  for (const d of drafts.data) for (const b of d.business.branches) draftOfPlace.set(b.id, d)
  // Drafts never sent for review have no claim yet: they show on their own.
  const unsent = drafts.data.filter(
    (d) => d.business.verification === 'UNVERIFIED' && !claims.data.some((c) => d.business.branches.some((b) => b.id === c.placeId)),
  )

  const doWithdraw = () => {
    if (!confirming) return
    setError(null)
    withdraw.mutate(confirming.id, {
      onSuccess: () => setConfirming(null),
      onError: (e) => {
        setConfirming(null)
        setError(claimError(e))
      },
    })
  }

  if (claims.data.length === 0 && unsent.length === 0 && (transfers.data?.length ?? 0) === 0) {
    return (
      <View style={styles.pad}>
        <EmptyState
          title="مفيش طلبات لسه"
          helper="لو مكان على حواليك بتاعك، افتحه واطلب ملكيته. ولو مش موجود، ضيف نشاطك."
          icon="document-text-outline"
          action={enabled ? { label: 'ضيف نشاطي', onPress: () => router.push('/owner/add-business') } : undefined}
        />
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {error ? <Banner variant="warning" message={error} /> : null}

      <TransferCards />

      {unsent.map((d) => (
        <Surface key={d.business.id} style={styles.card}>
          <AppText variant="headline">{d.business.nameAr || d.business.name}</AppText>
          <AppText variant="label" color="warning">
            مسودة لسه ما اتبعتتش
          </AppText>
          <AppText variant="callout" color="ink2">
            كمّل بصورة للمكان عشان نراجعه.
          </AppText>
          <Button
            label="كمّل وابعت للمراجعة"
            onPress={() => router.push({ pathname: '/owner/submit/[businessId]', params: { businessId: d.business.id } })}
          />
        </Surface>
      ))}

      {claims.data.map((c) => {
        const state = CLAIM_STATE[c.status]
        const reason = reasonText(c)
        const retry = retryAfter(c)
        const draft = draftOfPlace.get(c.placeId)
        const canRetryNow = !!retry && retry.getTime() <= Date.now()
        return (
          <Surface key={c.id} style={styles.card} accessibilityLabel={`${c.placeNameAr || c.placeName}: ${state.label}`}>
            <AppText variant="headline">{c.placeNameAr || c.placeName}</AppText>
            <AppText variant="label" color={TONE_COLOR[state.tone]}>
              {state.label}
            </AppText>
            <AppText variant="callout" color="ink2">
              {state.helper}
            </AppText>
            {c.status === 'MORE_INFO_REQUIRED' && c.infoRequest ? (
              <Banner variant="info" message={`سؤال الفريق: ${c.infoRequest}`} />
            ) : null}
            {reason ? <AppText variant="callout">{`السبب: ${reason}`}</AppText> : null}
            {retry && !draft ? (
              <AppText variant="caption" color="ink2">
                {canRetryNow ? 'تقدر تقدّم طلب جديد دلوقتي.' : `تقدر تقدّم تاني بعد ${dateLabel(retry)}.`}
              </AppText>
            ) : null}

            <View style={styles.actions}>
              {c.status === 'MORE_INFO_REQUIRED' ? (
                <Button
                  label="رد على الفريق"
                  onPress={() => router.push({ pathname: '/owner/answer/[id]', params: { id: c.id } })}
                />
              ) : null}
              {(c.status === 'REJECTED' || c.status === 'WITHDRAWN') && draft && draft.business.verification !== 'PENDING' ? (
                <Button
                  label={c.status === 'REJECTED' ? 'عدّل وابعت تاني' : 'ابعت للمراجعة تاني'}
                  onPress={() =>
                    router.push({ pathname: '/owner/submit/[businessId]', params: { businessId: draft.business.id } })
                  }
                />
              ) : null}
              {c.status === 'REJECTED' && !draft && canRetryNow ? (
                <Button
                  label="اطلب الملكية تاني"
                  onPress={() => router.push({ pathname: '/owner/claim/[placeId]', params: { placeId: c.placeId } })}
                />
              ) : null}
              {isOpenClaim(c.status) ? (
                <Button label="اسحب الطلب" variant="secondary" onPress={() => setConfirming(c)} />
              ) : null}
            </View>
          </Surface>
        )
      })}

      <ConfirmDialog
        visible={!!confirming}
        title="تسحب الطلب؟"
        message="الطلب هيتقفل. تقدر تقدّم طلب جديد بعد كده."
        confirmLabel="اسحب الطلب"
        cancelLabel="لأ"
        destructive
        loading={withdraw.isPending}
        onConfirm={doWithdraw}
        onCancel={() => setConfirming(null)}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl },
  card: { padding: space.lg, gap: space.sm },
  actions: { gap: space.sm, marginTop: space.sm },
})
