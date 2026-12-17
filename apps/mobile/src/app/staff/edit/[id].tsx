import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import { BuildingStep } from '@/components/staff/BuildingStep'
import { QuickAddForm } from '@/components/staff/QuickAddForm'
import { ErrorState, useToast } from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useStaffStrings } from '@/i18n/staff'
import { useUiStrings } from '@/i18n/ui'
import { useLocale } from '@hawaleak/i18n'
import { space } from '@/theme'
import { usePlace } from '@/hooks/usePlaces'
import { useSavePlaceEntry } from '@/hooks/useStaffPlaces'
import { currentLinkSummary } from '@/lib/buildingLink'
import { attributesToDraft } from '@/lib/attributeForm'
import { placeCategory } from '@/lib/categories'
import { fromWeekly } from '@/lib/hoursForm'
import { EMPTY_DRAFT, type QuickAddDraft } from '@/store/useQuickAddDraft'

/** Fix an entry with the same form (not persisted as a draft). */
export default function EditPlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { data: place, isLoading, isError, refetch } = usePlace(id)
  const save = useSavePlaceEntry()
  const toast = useToast()
  const t = useStaffStrings().edit
  const ui = useUiStrings()
  const { locale } = useLocale()
  const [draft, setDraft] = useState<QuickAddDraft | null>(null)

  useEffect(() => {
    if (!place || draft) return
    setDraft({
      ...EMPTY_DRAFT,
      categoryId: place.categoryId,
      nameAr: place.nameAr ?? '',
      name: place.name === place.nameAr ? '' : place.name,
      lat: place.lat,
      lng: place.lng,
      // The saved point is the baseline for "moved by hand".
      fixLat: place.lat,
      fixLng: place.lng,
      landmarkAr: place.landmarkAr ?? '',
      accessNotesAr: place.accessNotesAr ?? '',
      photoUrl: place.coverImage ?? undefined,
      phone: place.phone ?? '',
      whatsappSameAsPhone: !place.whatsapp || place.whatsapp === place.phone,
      whatsapp: place.whatsapp ?? '',
      hours: fromWeekly(place.hours ?? []),
      hasDelivery: place.hasDelivery,
      attributes: attributesToDraft(place.attributes),
      offerings: place.offerings ?? '',
      menuUrl: place.menuUrl ?? undefined,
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
      title={t.title}
      editingId={id}
      saved={place ? { categoryId: place.categoryId, attributes: place.attributes ?? {} } : undefined}
      extra={
        place ? (
          <>
            <BuildingStep placeId={id} lat={place.lat} lng={place.lng} current={currentLinkSummary(place, locale)} />
            {placeCategory(place).supportsDoctors ? <PlaceDoctors placeId={id} staff /> : null}
          </>
        ) : null
      }
      update={(patch) => setDraft((d) => (d ? { ...d, ...patch } : d))}
      submitLabel={t.submit}
      onSubmit={async (input) => {
        await save.mutateAsync({ id, input })
        toast.show(ui.savedToast)
        router.back()
      }}
    />
  )
}

const styles = StyleSheet.create({ pad: { padding: space.xl } })
