import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { EvidenceStep } from '@/components/owner/EvidenceStep'
import { useToast } from '@/components/ui'
import { claimKeys } from '@/hooks/useClaims'
import { api } from '@/lib/api'
import type { EvidencePayload } from '@/lib/ownerClaims'

/** Send a draft business for review: the same photo evidence as a claim. */
export default function SubmitDraftScreen() {
  const { businessId } = useLocalSearchParams<{ businessId: string }>()
  const router = useRouter()
  const qc = useQueryClient()
  const toast = useToast()

  const submit = async ({ photo, note }: { photo?: EvidencePayload; note: string }) => {
    await api.post(`/businesses/${encodeURIComponent(businessId)}/submit`, { ...photo, note: note || undefined })
    await qc.invalidateQueries({ queryKey: claimKeys.all })
    toast.show('نشاطك اتبعت للمراجعة')
    router.replace('/owner/requests')
  }

  return (
    <EvidenceStep
      submitLabel="ابعت للمراجعة"
      onSubmit={submit}
      noteLabel="ملاحظة للفريق (اختياري)"
      intro="صوّر واجهة المكان وانت فيه. الصورة والموقع بيتسجلوا وقت التصوير، وفريقنا بيتصل بالرقم اللي كتبته قبل الموافقة."
    />
  )
}
