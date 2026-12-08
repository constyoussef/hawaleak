import { useState } from 'react'
import { useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { ConfirmDialog, useToast } from '@/components/ui'
import { QuickAddForm } from '@/components/staff/QuickAddForm'
import { useSavePlaceEntry } from '@/hooks/useStaffPlaces'
import { SAVED_MESSAGE } from '@/hooks/useSaveFeedback'
import { useQuickAddDraft } from '@/store/useQuickAddDraft'

/** Add a place on site in under a minute. The draft survives app restarts. */
export default function AddPlaceScreen() {
  const draft = useQuickAddDraft((s) => s.draft)
  const update = useQuickAddDraft((s) => s.update)
  const reset = useQuickAddDraft((s) => s.reset)
  const save = useSavePlaceEntry()
  const router = useRouter()
  const toast = useToast()
  // A saved clinic: offer to add its doctors right away.
  const [clinic, setClinic] = useState<{ id: string; name: string } | null>(null)

  return (
    <>
      <QuickAddForm
        draft={draft}
        update={update}
        submitLabel="حفظ المكان"
        onSubmit={async (input) => {
          const place = await save.mutateAsync({ input })
          // Keep the type: the next place on the street is often the same kind.
          reset(true)
          const name = place.nameAr ?? place.name
          if (place.type === PlaceType.CLINIC) setClinic({ id: place.id, name })
          else toast.show(`${SAVED_MESSAGE}: ${name}`)
        }}
      />
      <ConfirmDialog
        visible={clinic !== null}
        title={`${SAVED_MESSAGE}: ${clinic?.name ?? ''}`}
        message="تضيف دكاترة العيادة دلوقتي؟"
        confirmLabel="ضيف دكاترة"
        cancelLabel="بعدين"
        onCancel={() => setClinic(null)}
        onConfirm={() => {
          const id = clinic?.id
          setClinic(null)
          if (id) router.push(`/staff/edit/${id}`)
        }}
      />
    </>
  )
}
