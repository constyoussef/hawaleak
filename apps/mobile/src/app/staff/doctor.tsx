import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import {
  AppText,
  Button,
  Chip,
  ConfirmDialog,
  ErrorState,
  ListSection,
  SectionHeader,
  TextField,
  useToast,
} from '@/components/ui'
import { ChoiceGrid, type ChoiceOption } from '@/components/staff/ChoiceGrid'
import { SwitchField } from '@/components/staff/SwitchField'
import { FormPage } from '@/components/staff/FormPage'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { saveErrorMessage } from '@/lib/saveError'
import { SAVED_MESSAGE } from '@/hooks/useSaveFeedback'
import { useDoctor, useRemovePractice, useSaveDoctor } from '@/hooks/useDoctors'
import { usePlace } from '@/hooks/usePlaces'
import {
  EMPTY_DOCTOR_FORM,
  buildCreateInput,
  buildPracticeInput,
  buildUpdateInput,
  formFromDoctor,
  formReady,
  hasMultiSession,
  type DoctorFormState,
} from '@/lib/doctorForm'
import { SPECIALTIES, SPECIALTY_META, TITLES, TITLE_LABEL } from '@/lib/doctors'
import { displayName } from '@/lib/format'
import { DEFAULT_HOURS } from '@/lib/hoursForm'
import { space } from '@/theme'

const SPECIALTY_TILES = SPECIALTIES.map((s) => ({
  value: s,
  label: SPECIALTY_META[s].label,
  icon: SPECIALTY_META[s].icon,
})) satisfies ChoiceOption<(typeof SPECIALTIES)[number]>[]

/** Add or fix a doctor at one clinic (params: placeId, optional doctorId). */
export default function StaffDoctorScreen() {
  const { placeId, doctorId } = useLocalSearchParams<{
    placeId: string
    doctorId?: string
  }>()
  const doctor = useDoctor(doctorId)

  if (doctorId && doctor.isPending) return <ScreenSkeleton />
  if (doctorId && (doctor.isError || !doctor.data)) {
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={doctor.refetch} />
      </View>
    )
  }
  return (
    <DoctorForm
      placeId={placeId}
      doctorId={doctorId}
      initial={
        doctor.data ? formFromDoctor(doctor.data, placeId) : EMPTY_DOCTOR_FORM
      }
      multiSession={
        !!doctor.data?.practices.find((p) => p.place.id === placeId)?.hours
          .length &&
        hasMultiSession(
          doctor.data.practices.find((p) => p.place.id === placeId)!.hours,
        )
      }
      hadHours={
        !!doctor.data?.practices.find((p) => p.place.id === placeId)?.hours
          .length
      }
    />
  )
}

function DoctorForm({
  placeId,
  doctorId,
  initial,
  multiSession,
  hadHours,
}: {
  placeId: string
  doctorId?: string
  initial: DoctorFormState
  multiSession: boolean
  hadHours: boolean
}) {
  const router = useRouter()
  const toast = useToast()
  const place = usePlace(placeId).data
  const save = useSaveDoctor()
  const remove = useRemovePractice()
  const [form, setForm] = useState<DoctorFormState>(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const editing = !!doctorId
  const patch = (p: Partial<DoctorFormState>) =>
    setForm((f) => ({ ...f, ...p }))

  const submit = async () => {
    if (!formReady(form)) return
    setBusy(true)
    setError(null)
    try {
      if (doctorId) {
        await save.mutateAsync({
          doctorId,
          placeId,
          doctor: buildUpdateInput(form),
          practice: buildPracticeInput(form, 'edit'),
        })
      } else {
        await save.mutateAsync({ create: buildCreateInput(placeId, form) })
      }
      toast.show(SAVED_MESSAGE)
      router.back()
    } catch (e) {
      setError(saveErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const removeFromClinic = async () => {
    if (!doctorId) return
    setBusy(true)
    setError(null)
    try {
      await remove.mutateAsync({ doctorId, placeId })
      setConfirming(false)
      router.back()
    } catch {
      setConfirming(false)
      setError('مقدرناش نشيله. جرّب تاني.')
    } finally {
      setBusy(false)
    }
  }

  const ready = formReady(form)

  return (
    <FormPage
      error={error}
      footer={
        <>
          <Button
            label={editing ? 'حفظ التعديلات' : 'حفظ الدكتور'}
            size="lg"
            fullWidth
            loading={busy && !confirming}
            disabled={!ready || busy}
            onPress={submit}
          />
          {!ready ? (
            <AppText variant="caption" color="ink2" style={styles.center}>
              لازم: الاسم والتخصص
            </AppText>
          ) : null}
        </>
      }
    >
      <Stack.Screen
        options={{ title: editing ? 'تعديل دكتور' : 'إضافة دكتور' }}
      />
      {place ? (
        <AppText variant="bodyLarge" color="ink2">
          العيادة: {displayName(place)}
        </AppText>
      ) : null}

      <TextField
        label="اسم الدكتور *"
        placeholder="زي ما مكتوب على اليافطة"
        value={form.name}
        onChangeText={(name) => patch({ name })}
      />

      <View style={styles.section}>
        <SectionHeader title="اللقب" />
        <View style={styles.chips}>
          {TITLES.map((t) => (
            <Chip
              key={t}
              label={TITLE_LABEL[t]}
              selected={form.title === t}
              onPress={() => patch({ title: t })}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title="التخصص *" />
        <ChoiceGrid
          options={SPECIALTY_TILES}
          value={form.specialty}
          onChange={(specialty) => patch({ specialty })}
        />
      </View>

      <TextField
        label="سعر الكشف (جنيه)"
        placeholder="مثلاً 200"
        keyboardType="number-pad"
        ltr
        value={form.fee}
        onChangeText={(fee) => patch({ fee })}
      />

      <ListSection>
        <SwitchField
          title="الحجز بالتليفون"
          value={form.bookingByPhone}
          onChange={(bookingByPhone) => patch({ bookingByPhone })}
        />
      </ListSection>
      <TextField
        label="رقم الحجز"
        helper="لو مختلف عن رقم العيادة."
        keyboardType="phone-pad"
        ltr
        value={form.bookingPhone}
        onChangeText={(bookingPhone) => patch({ bookingPhone })}
      />

      <View style={styles.section}>
        <SectionHeader title="المواعيد" />
        {form.hours ? (
          <>
            <HoursEditor
              value={form.hours}
              onChange={(hours) => patch({ hours })}
            />
            {!hadHours ? (
              <Button
                label="من غير مواعيد"
                variant="plain"
                onPress={() => patch({ hours: null })}
              />
            ) : null}
          </>
        ) : multiSession ? (
          <AppText variant="bodyLarge" color="ink2">
            مواعيد الدكتور فيها أكتر من فترة في اليوم، مش بتتعدل من هنا ومش
            هتتغير.
          </AppText>
        ) : (
          <Button
            label="ضيف المواعيد"
            variant="secondary"
            icon="time-outline"
            onPress={() => patch({ hours: DEFAULT_HOURS })}
          />
        )}
      </View>

      {editing ? (
        <Button
          label="شيل من العيادة"
          variant="destructive"
          disabled={busy}
          onPress={() => setConfirming(true)}
        />
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title="شيل من العيادة"
        message="الدكتور هيتشال من العيادة دي بس. متأكد؟"
        confirmLabel="شيل"
        cancelLabel="إلغاء"
        destructive
        loading={busy}
        onConfirm={removeFromClinic}
        onCancel={() => setConfirming(false)}
      />
    </FormPage>
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  center: { textAlign: 'center' },
})
