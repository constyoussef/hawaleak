import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { MyBusiness } from '@hawaleak/types'
import {
  Banner,
  Button,
  CategoryIcon,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Surface,
  Text,
} from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { ClaimPill } from '@/components/owner/ClaimPill'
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
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** "طلباتي": the user's claims and draft businesses, each with its state and what they can do next. */
export default function RequestsScreen() {
  const styles = useThemedStyles(makeStyles)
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
      <Text variant="largeHeading" accessibilityRole="header">
        طلباتي
      </Text>
      {error ? <Banner variant="warning" message={error} /> : null}

      <TransferCards />

      {unsent.map((d) => (
        <Surface key={d.business.id} style={styles.card}>
          <View style={styles.head}>
            <CategoryIcon icon="storefront-outline" size={40} />
            <Text variant="headline" style={styles.name}>
              {d.business.nameAr || d.business.name}
            </Text>
          </View>
          <ClaimPill tone="action" label="مسودة لسه ما اتبعتتش" />
          <Text variant="bodySmall" color="ink2">
            كمّل بصورة للمكان عشان نراجعه.
          </Text>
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
            <View style={styles.head}>
              <CategoryIcon icon="storefront-outline" size={40} />
              <Text variant="headline" style={styles.name}>
                {c.placeNameAr || c.placeName}
              </Text>
            </View>
            <ClaimPill tone={state.tone} label={state.label} />
            <Text variant="bodySmall" color="ink2">
              {state.helper}
            </Text>
            {c.status === 'MORE_INFO_REQUIRED' && c.infoRequest ? (
              <View style={styles.question}>
                <Text variant="bodySmall">{`سؤال الفريق: ${c.infoRequest}`}</Text>
              </View>
            ) : null}
            {reason ? <Text variant="bodySmall">{`السبب: ${reason}`}</Text> : null}
            {retry && !draft ? (
              <Text variant="caption" color="ink2">
                {canRetryNow ? 'تقدر تقدّم طلب جديد دلوقتي.' : `تقدر تقدّم تاني بعد ${dateLabel(retry)}.`}
              </Text>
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
                <Button label="اسحب الطلب" variant="plain" onPress={() => setConfirming(c)} />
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

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pad: { padding: space.xl },
    content: { padding: space.xl, gap: space.lg, paddingBottom: space.xxxl },
    card: { padding: space.lg, gap: space.md, borderRadius: radius.xl },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    name: { flex: 1 },
    question: { padding: space.md, borderRadius: radius.md, backgroundColor: t.colors.surface2 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  })
