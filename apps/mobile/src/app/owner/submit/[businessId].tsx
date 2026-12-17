import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { EvidenceStep } from '@/components/owner/EvidenceStep'
import { useToast } from '@/components/ui'
import { claimKeys } from '@/hooks/useClaims'
import { api } from '@/lib/api'
import type { EvidencePayload } from '@/lib/ownerClaims'
import { useOwnerStrings } from '@/i18n/owner'

/** Send a draft business for review: the same photo evidence as a claim. */
export default function SubmitDraftScreen() {
  const { businessId } = useLocalSearchParams<{ businessId: string }>()
  const router = useRouter()
  const qc = useQueryClient()
  const toast = useToast()
  const t = useOwnerStrings()

  const submit = async ({ photo, note }: { photo?: EvidencePayload; note: string }) => {
    await api.post(`/businesses/${encodeURIComponent(businessId)}/submit`, { ...photo, note: note || undefined })
    await qc.invalidateQueries({ queryKey: claimKeys.all })
    toast.show(t.submit.sentToast)
    router.replace('/owner/requests')
  }

  return (
    <EvidenceStep
      submitLabel={t.common.sendForReview}
      onSubmit={submit}
      noteLabel={t.common.noteForTeamLabel}
      intro={t.submit.intro}
    />
  )
}
