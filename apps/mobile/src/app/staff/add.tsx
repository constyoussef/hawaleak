import { Alert } from 'react-native'
import { QuickAddForm } from '@/components/staff/QuickAddForm'
import { useSavePlaceEntry } from '@/hooks/useStaffPlaces'
import { useQuickAddDraft } from '@/store/useQuickAddDraft'

/** Add a place on site in under a minute. The draft survives app restarts. */
export default function AddPlaceScreen() {
  const draft = useQuickAddDraft((s) => s.draft)
  const update = useQuickAddDraft((s) => s.update)
  const reset = useQuickAddDraft((s) => s.reset)
  const save = useSavePlaceEntry()

  return (
    <QuickAddForm
      draft={draft}
      update={update}
      submitLabel="حفظ المكان"
      onSubmit={async (input) => {
        const place = await save.mutateAsync({ input })
        // Keep the type: the next place on the street is often the same kind.
        reset(true)
        Alert.alert('اتحفظ ✓', `${place.nameAr ?? place.name}`)
      }}
    />
  )
}
