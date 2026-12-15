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
      title="بيقدّم إيه / التوصيل"
      kicker="مكاني"
      error={feedback.error}
      footer={
        <Button
          label="حفظ"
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
        label="بتقدّم إيه؟"
        helper={`اكتب الحاجات اللي عندكم، مثلاً: بيتزا، كريب، مشروبات. (${offerings.length}/${OFFERINGS_MAX})`}
        multiline
        maxLength={OFFERINGS_MAX}
        value={offerings}
        onChangeText={setOfferings}
      />
      <ListSection>
        <SwitchField title="عندكم توصيل؟" value={hasDelivery} onChange={setHasDelivery} />
      </ListSection>

      <View style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          إزاي العميل يوصلكم
        </Text>
        <TextField
          label="علامة مميزة جنبكم"
          helper="مثلاً: جنب بنك مصر، قدام الجامع"
          maxLength={LANDMARK_MAX}
          value={landmarkAr}
          onChangeText={setLandmarkAr}
        />
        <TextField
          label="ملاحظات للوصول"
          helper="مثلاً: الباب من الشارع الجانبي، الدور التاني بالأسانسير"
          multiline
          maxLength={ACCESS_NOTES_MAX}
          value={accessNotesAr}
          onChangeText={setAccessNotesAr}
        />
        <Button
          label={english ? 'إخفاء الإنجليزي' : 'English'}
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
          العنوان والموقع
        </Text>
        <ListSection>
          <ListRow title="الشارع" subtitle={street || 'مش مسجّل'} />
          <ListRow title="رقم المبنى" subtitle={place.buildingNumber || 'مش مسجّل'} />
          <ListRow title="الدبوس على الخريطة" subtitle="متسجّل" />
        </ListSection>
        <Text variant="caption" color="ink2">
          بنراجع العنوان والموقع بنفسنا عشان يفضلوا دقيقين.
        </Text>
        <Button
          label="لتعديل العنوان أو الموقع كلّمنا"
          variant="secondary"
          onPress={() => Linking.openURL(whatsappUrl(SUPPORT_WHATSAPP))}
        />
      </View>
    </FormPage>
  )
}

const styles = StyleSheet.create({ pad: { padding: space.lg }, section: { gap: space.md } })
