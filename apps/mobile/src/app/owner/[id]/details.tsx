import { useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { Button, ErrorState, ListRow, ListSection, Text, TextField } from '@/components/ui'
import { SwitchField } from '@/components/staff/SwitchField'
import { FormPage } from '@/components/staff/FormPage'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { whatsappUrl } from '@/lib/contact'
import { ACCESS_NOTES_MAX, LANDMARK_MAX, OFFERINGS_MAX, buildDetailsUpdate } from '@/lib/ownerPayload'
import { SUPPORT_WHATSAPP } from '@/lib/support'
import { useOwnerStrings } from '@/i18n/owner'
import { space } from '@/theme'

export default function OwnerDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <ScreenSkeleton rows={2} />
  if (isError || !place)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )
  return <DetailsBody place={place} />
}

function DetailsBody({ place }: { place: OwnerPlace }) {
  const t = useOwnerStrings()
  const save = useUpdateOwnerPlace(place.id)
  const feedback = useSaveFeedback()
  const [offerings, setOfferings] = useState(place.offerings ?? '')
  const [hasDelivery, setHasDelivery] = useState(place.hasDelivery)
  const [landmarkAr, setLandmarkAr] = useState(place.landmarkAr ?? '')
  const [accessNotesAr, setAccessNotesAr] = useState(place.accessNotesAr ?? '')
  const [landmark, setLandmark] = useState(place.landmark ?? '')
  const [accessNotes, setAccessNotes] = useState(place.accessNotes ?? '')
  const [english, setEnglish] = useState(!!(place.landmark || place.accessNotes))
  const street = place.streetAr || place.street

  return (
    <FormPage
      title={t.details.title}
      kicker={t.common.myPlace}
      error={feedback.error}
      footer={
        <Button
          label={t.common.save}
          size="lg"
          fullWidth
          loading={save.isPending}
          onPress={() => save.mutate(
              buildDetailsUpdate(offerings, hasDelivery, { landmarkAr, accessNotesAr, landmark, accessNotes }),
              feedback.handlers,
            )}
        />
      }
    >
      <TextField
        label={t.details.offeringsLabel}
        helper={t.details.offeringsHelper({ count: offerings.length, max: OFFERINGS_MAX })}
        multiline
        maxLength={OFFERINGS_MAX}
        value={offerings}
        onChangeText={setOfferings}
      />
      <ListSection>
        <SwitchField title={t.details.deliverySwitch} value={hasDelivery} onChange={setHasDelivery} />
      </ListSection>

      <View style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          {t.details.howToReachHeading}
        </Text>
        <TextField
          label={t.details.landmarkArLabel}
          helper={t.details.landmarkArHelper}
          maxLength={LANDMARK_MAX}
          value={landmarkAr}
          onChangeText={setLandmarkAr}
        />
        <TextField
          label={t.details.accessNotesArLabel}
          helper={t.details.accessNotesArHelper}
          multiline
          maxLength={ACCESS_NOTES_MAX}
          value={accessNotesAr}
          onChangeText={setAccessNotesAr}
        />
        <Button
          label={english ? t.details.hideEnglish : t.details.showEnglish}
          variant="plain"
          onPress={() => setEnglish((v) => !v)}
        />
        {english ? (
          <>
            <TextField label="Landmark" ltr maxLength={LANDMARK_MAX} value={landmark} onChangeText={setLandmark} />
            <TextField label="Access notes" ltr multiline maxLength={ACCESS_NOTES_MAX} value={accessNotes} onChangeText={setAccessNotes} />
          </>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          {t.details.addressLocationHeading}
        </Text>
        <ListSection>
          <ListRow title={t.details.streetRow} subtitle={street || t.common.notListed} />
          <ListRow title={t.details.buildingRow} subtitle={place.buildingNumber || t.common.notListed} />
          <ListRow title={t.details.pinRow} subtitle={t.details.pinRecorded} />
        </ListSection>
        <Text variant="caption" color="ink2">
          {t.details.addressVerificationNote}
        </Text>
        <Button
          label={t.details.contactSupportButton}
          variant="secondary"
          onPress={() => Linking.openURL(whatsappUrl(SUPPORT_WHATSAPP))}
        />
      </View>
    </FormPage>
  )
}

const styles = StyleSheet.create({ pad: { padding: space.lg }, section: { gap: space.md } })
