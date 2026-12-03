import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { QuickAddForm } from '@/components/staff/QuickAddForm'
import { useSavePlaceEntry } from '@/hooks/useStaffPlaces'
import { useQuickAddDraft } from '@/store/useQuickAddDraft'

/** Add a place on site in under a minute. The draft survives app restarts. */
export default function AddPlaceScreen() {
  const draft = useQuickAddDraft((s) => s.draft)
  const update = useQuickAddDraft((s) => s.update)
  const reset = useQuickAddDraft((s) => s.reset)
  const save = useSavePlaceEntry()
  const router = useRouter()

  return (
    <QuickAddForm
      draft={draft}
      update={update}
      submitLabel="حفظ المكان"
      onSubmit={async (input) => {
        const place = await save.mutateAsync({ input })
        // Keep the type: the next place on the street is often the same kind.
        reset(true)
        const name = `${place.nameAr ?? place.name}`
        if (place.type === PlaceType.CLINIC) {
          // Doctors are added from the clinic's edit screen.
          Alert.alert('اتحفظ ✓', name, [
            { text: 'تمام', style: 'cancel' },
            {
              text: 'ضيف دكاترة',
              onPress: () => router.push(`/staff/edit/${place.id}`),
            },
          ])
        } else {
          Alert.alert('اتحفظ ✓', name)
        }
      }}
    />
  )
}
