import { useLocalSearchParams, useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { AppText, Banner, EmptyState, Skeleton, useToast } from '@/components/ui'
import { EvidenceStep } from '@/components/owner/EvidenceStep'
import { useAnswerClaim, useMyClaims } from '@/hooks/useClaims'
import type { EvidencePayload } from '@/lib/ownerClaims'
import { useOwnerStrings } from '@/i18n/owner'
import { space } from '@/theme'

/** Answer the officer's question: a note, and optionally a new photo. */
export default function AnswerClaimScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const toast = useToast()
  const t = useOwnerStrings()
  const claims = useMyClaims()
  const answer = useAnswerClaim()
  const claim = claims.data?.find((c) => c.id === id)

  if (claims.isPending) {
    return (
      <View style={styles.pad}>
        <Skeleton height={120} />
      </View>
    )
  }
  if (!claim || claim.status !== 'MORE_INFO_REQUIRED') {
    return (
      <View style={styles.pad}>
        <EmptyState title={t.answer.notWaitingTitle} icon="checkmark-circle-outline" />
      </View>
    )
  }

  const submit = async ({ photo, note }: { photo?: EvidencePayload; note: string }) => {
    await answer.mutateAsync({ id: claim.id, note, photo })
    toast.show(t.answer.sentToast)
    router.replace('/owner/requests')
  }

  return (
    <EvidenceStep
      submitLabel={t.answer.submitLabel}
      onSubmit={submit}
      photoOptional
      noteRequired
      noteLabel={t.answer.noteLabel}
      intro={
        <View style={styles.intro}>
          <AppText variant="headline">{claim.placeNameAr || claim.placeName}</AppText>
          {claim.infoRequest ? <Banner variant="info" message={t.common.teamQuestionBanner({ question: claim.infoRequest })} /> : null}
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  intro: { gap: space.sm },
})
