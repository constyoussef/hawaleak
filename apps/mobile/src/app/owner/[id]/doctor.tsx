import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { PublicDoctor } from '@hawaleak/types'
import {
  AppText,
  Button,
  ErrorState,
  ListSection,
  SectionHeader,
  TextField,
} from '@/components/ui'
import { SwitchField } from '@/components/staff/SwitchField'
import { FormPage } from '@/components/staff/FormPage'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useDoctor } from '@/hooks/useDoctors'
import { useSetOwnerPractice } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { buildPracticeInput, formFromDoctor, hasMultiSession, type DoctorFormState } from '@/lib/doctorForm'
import { DEFAULT_HOURS } from '@/lib/hoursForm'
import { cleanPhone, phoneProblem } from '@/lib/ownerPayload'
import { useOwnerStrings } from '@/i18n/owner'
import { space } from '@/theme'

/** One doctor's fee, booking and hours at the owner's clinic. */
export default function OwnerDoctorScreen() {
  const { id, doctorId } = useLocalSearchParams<{ id: string; doctorId: string }>()
  const doctor = useDoctor(doctorId)
  if (doctor.isPending) return <ScreenSkeleton rows={3} />
  if (doctor.isError || !doctor.data)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={doctor.refetch} />
      </View>
    )
  return <PracticeForm placeId={id} doctor={doctor.data} />
}

function PracticeForm({ placeId, doctor }: { placeId: string; doctor: PublicDoctor }) {
  const t = useOwnerStrings()
  const save = useSetOwnerPractice(placeId)
  const feedback = useSaveFeedback()
  const rows = doctor.practices.find((p) => p.place.id === placeId)?.hours ?? []
  const multiSession = hasMultiSession(rows)
  const [form, setForm] = useState<DoctorFormState>(() => formFromDoctor(doctor, placeId))
  const patch = (p: Partial<DoctorFormState>) => setForm((f) => ({ ...f, ...p }))
  const problem = phoneProblem(form.bookingPhone)

  const submit = () =>
    save.mutate(
      {
        doctorId: doctor.id,
        input: buildPracticeInput({ ...form, bookingPhone: cleanPhone(form.bookingPhone) }, 'edit'),
      },
      feedback.handlers,
    )

  return (
    <FormPage
      error={feedback.error}
      footer={
        <Button
          label={t.common.save}
          size="lg"
          fullWidth
          loading={save.isPending}
          disabled={!!problem}
          onPress={submit}
        />
      }
    >
      <AppText variant="largeHeading" accessibilityRole="header">
        {doctor.nameAr || doctor.name}
      </AppText>
      <TextField
        label={t.doctors.feeLabel}
        placeholder={t.doctors.feePlaceholder}
        keyboardType="number-pad"
        ltr
        value={form.fee}
        onChangeText={(fee) => patch({ fee })}
      />
      <ListSection>
        <SwitchField
          title={t.doctors.bookingSwitch}
          value={form.bookingByPhone}
          onChange={(bookingByPhone) => patch({ bookingByPhone })}
        />
      </ListSection>
      <TextField
        label={t.doctors.bookingPhoneLabel}
        helper={t.doctors.bookingPhoneHelper}
        error={problem ?? undefined}
        keyboardType="phone-pad"
        ltr
        value={form.bookingPhone}
        onChangeText={(bookingPhone) => patch({ bookingPhone })}
      />
      <View style={styles.section}>
        <SectionHeader title={t.doctors.doctorHoursHeading} />
        {multiSession ? (
          <AppText variant="bodyLarge" color="ink2">
            {t.doctors.multiSessionNote}
          </AppText>
        ) : form.hours ? (
          <HoursEditor value={form.hours} onChange={(hours) => patch({ hours })} />
        ) : (
          <Button
            label={t.doctors.addHoursButton}
            variant="secondary"
            icon="add"
            onPress={() => patch({ hours: DEFAULT_HOURS })}
          />
        )}
      </View>
    </FormPage>
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.xl },
  section: { gap: space.md },
})
