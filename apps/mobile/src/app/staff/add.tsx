import { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { Button, Text, useToast } from '@/components/ui'
import { BuildingStep } from '@/components/staff/BuildingStep'
import { QuickAddForm } from '@/components/staff/QuickAddForm'
import { useSavePlaceEntry } from '@/hooks/useStaffPlaces'
import { useStaffStrings } from '@/i18n/staff'
import { useUiStrings } from '@/i18n/ui'
import { useQuickAddDraft } from '@/store/useQuickAddDraft'
import { space, useTheme } from '@/theme'

interface SavedPlace {
  id: string
  name: string
  lat: number
  lng: number
  clinic: boolean
}

/** Add a place on site in under a minute. The draft survives app restarts. */
export default function AddPlaceScreen() {
  const { colors } = useTheme()
  const draft = useQuickAddDraft((s) => s.draft)
  const update = useQuickAddDraft((s) => s.update)
  const reset = useQuickAddDraft((s) => s.reset)
  const save = useSavePlaceEntry()
  const router = useRouter()
  const toast = useToast()
  const t = useStaffStrings().add
  const ui = useUiStrings()
  // The success screen: building step, doctors for a clinic, then the next place.
  const [saved, setSaved] = useState<SavedPlace | null>(null)

  if (saved)
    return (
      <ScrollView style={{ backgroundColor: colors.canvas }} contentContainerStyle={styles.saved}>
        <Text variant="largeHeading" accessibilityRole="header">
          {saved.name}
        </Text>
        <Text color="ink2">{t.saved}</Text>
        <BuildingStep placeId={saved.id} lat={saved.lat} lng={saved.lng} />
        {saved.clinic ? (
          <Button label={t.addDoctors} variant="secondary" onPress={() => router.push(`/staff/edit/${saved.id}`)} />
        ) : null}
        <Button label={t.another} size="lg" fullWidth onPress={() => setSaved(null)} />
      </ScrollView>
    )

  return (
    <QuickAddForm
      draft={draft}
      update={update}
      submitLabel={t.submit}
      onSubmit={async (input) => {
        const place = await save.mutateAsync({ input })
        // Keep the category: the next place on the street is often the same kind.
        reset(true)
        const name = place.nameAr ?? place.name
        toast.show(`${ui.savedToast}: ${name}`)
        setSaved({ id: place.id, name, lat: place.lat, lng: place.lng, clinic: !!place.category?.supportsDoctors })
      }}
    />
  )
}

const styles = StyleSheet.create({ saved: { padding: space.xl, gap: space.lg } })
