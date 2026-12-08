import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import { QuickAddForm } from '@/components/staff/QuickAddForm'
import { ErrorState, useToast } from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { SAVED_MESSAGE } from '@/hooks/useSaveFeedback'
import { space } from '@/theme'
import { usePlace } from '@/hooks/usePlaces'
import { useSavePlaceEntry } from '@/hooks/useStaffPlaces'
import { fromWeekly } from '@/lib/hoursForm'
import { EMPTY_DRAFT, type QuickAddDraft } from '@/store/useQuickAddDraft'

/** Fix an entry with the same form (not persisted as a draft). */
export default function EditPlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { data: place, isLoading, isError, refetch } = usePlace(id)
  const save = useSavePlaceEntry()
  const toast = useToast()
  const [draft, setDraft] = useState<QuickAddDraft | null>(null)

  useEffect(() => {
    if (!place || draft) return
    const p = place as typeof place & Partial<Record<'hasBloodPressure' | 'hasBloodSugar' | 'cuisineType', unknown>>
    setDraft({
      ...EMPTY_DRAFT,
      type: place.type,
      nameAr: place.nameAr ?? '',
      name: place.name === place.nameAr ? '' : place.name,
      lat: place.lat,
      lng: place.lng,
      photoUrl: place.coverImage ?? undefined,
      phone: place.phone ?? '',
      whatsappSameAsPhone: !place.whatsapp || place.whatsapp === place.phone,
      whatsapp: place.whatsapp ?? '',
      hours: fromWeekly(place.hours ?? []),
      hasDelivery: place.hasDelivery,
      hasBloodPressure: p.hasBloodPressure === true,
      hasBloodSugar: p.hasBloodSugar === true,
      offerings: place.offerings ?? '',
      menuUrl: place.menuUrl ?? undefined,
      cuisineType: typeof p.cuisineType === 'string' ? p.cuisineType : undefined,
    })
  }, [place, draft])

  if (isLoading || (!draft && place)) return <ScreenSkeleton />
  if (isError || !draft)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )

  return (
    <QuickAddForm
      draft={draft}
      editingId={id}
      extra={
        place?.type === PlaceType.CLINIC ? (
          <PlaceDoctors placeId={id} staff />
        ) : null
      }
      update={(patch) => setDraft((d) => (d ? { ...d, ...patch } : d))}
      submitLabel="حفظ التعديلات"
      onSubmit={async (input) => {
        await save.mutateAsync({ id, input })
        toast.show(SAVED_MESSAGE)
        router.back()
      }}
    />
  )
}

const styles = StyleSheet.create({ pad: { padding: space.lg } })
