import { useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { PublicDoctor } from '@hawaleak/types'
import {
  AppText,
  Button,
  ErrorState,
  ListRow,
  ListSection,
  SectionHeader,
  TextField,
} from '@/components/ui'
import { FormScreen } from '@/components/layout/FormScreen'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useDoctor } from '@/hooks/useDoctors'
import { useSetOwnerPractice } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { buildPracticeInput, formFromDoctor, hasMultiSession, type DoctorFormState } from '@/lib/doctorForm'
import { DEFAULT_HOURS } from '@/lib/hoursForm'
import { cleanPhone, phoneProblem } from '@/lib/ownerPayload'
import { space, useTheme } from '@/theme'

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
  const { colors } = useTheme()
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
    <FormScreen
      error={feedback.error}
      footer={
        <Button
          label="حفظ"
          size="lg"
          fullWidth
          loading={save.isPending}
          disabled={!!problem}
          onPress={submit}
        />
      }
    >
      <AppText variant="title1" accessibilityRole="header">
        {doctor.nameAr || doctor.name}
      </AppText>
      <TextField
        label="سعر الكشف (جنيه)"
        placeholder="مثلاً 200"
        keyboardType="number-pad"
        ltr
        value={form.fee}
        onChangeText={(fee) => patch({ fee })}
      />
      <ListSection>
        <ListRow
          title="الحجز بالتليفون"
          onPress={() => patch({ bookingByPhone: !form.bookingByPhone })}
          trailing={
            <Switch
              accessibilityLabel="الحجز بالتليفون"
              value={form.bookingByPhone}
              onValueChange={(bookingByPhone) => patch({ bookingByPhone })}
              trackColor={{ true: colors.brand, false: colors.surface3 }}
            />
          }
        />
      </ListSection>
      <TextField
        label="رقم الحجز"
        helper="لو مختلف عن رقم العيادة."
        error={problem ?? undefined}
        keyboardType="phone-pad"
        ltr
        value={form.bookingPhone}
        onChangeText={(bookingPhone) => patch({ bookingPhone })}
      />
      <View style={styles.section}>
        <SectionHeader title="مواعيد الدكتور" />
        {multiSession ? (
          <AppText variant="callout" color="ink2">
            مواعيده فيها أكتر من فترة في اليوم. كلم فريق حواليك لتعديلها.
          </AppText>
        ) : form.hours ? (
          <HoursEditor value={form.hours} onChange={(hours) => patch({ hours })} />
        ) : (
          <Button
            label="ضيف المواعيد"
            variant="secondary"
            icon="add"
            onPress={() => patch({ hours: DEFAULT_HOURS })}
          />
        )}
      </View>
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  section: { gap: space.md },
})
