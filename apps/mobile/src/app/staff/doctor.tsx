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
import { useLocale } from '@hawaleak/i18n'
import { doctorText } from '@/i18n/doctorText'
import { useStaffStrings } from '@/i18n/staff'
import { useUiStrings } from '@/i18n/ui'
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
import { SPECIALTIES, SPECIALTY_META, TITLES } from '@/lib/doctors'
import { displayName } from '@/lib/format'
import { DEFAULT_HOURS } from '@/lib/hoursForm'
import { space } from '@/theme'

const specialtyTiles = (labels: Record<(typeof SPECIALTIES)[number], string>) =>
  SPECIALTIES.map((s) => ({
    value: s,
    label: labels[s],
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
  const { locale } = useLocale()
  const d = useStaffStrings().doctor
  const ui = useUiStrings()
  const labels = doctorText(locale)
  const tiles = specialtyTiles(labels.specialties)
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
      toast.show(ui.savedToast)
      router.back()
    } catch (e) {
      setError(saveErrorMessage(e, undefined, locale))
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
      setError(d.removeFailed)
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
            label={editing ? d.saveEdits : d.save}
            size="lg"
            fullWidth
            loading={busy && !confirming}
            disabled={!ready || busy}
            onPress={submit}
          />
          {!ready ? (
            <AppText variant="caption" color="ink2" style={styles.center}>
              {d.required}
            </AppText>
          ) : null}
        </>
      }
    >
      <Stack.Screen
        options={{ title: editing ? d.titleEdit : d.titleAdd }}
      />
      {place ? (
        <AppText variant="bodyLarge" color="ink2">
          {d.clinic({ name: displayName(place) })}
        </AppText>
      ) : null}

      <TextField
        label={d.name}
        placeholder={d.namePlaceholder}
        value={form.name}
        onChangeText={(name) => patch({ name })}
      />

      <View style={styles.section}>
        <SectionHeader title={d.titleSection} />
        <View style={styles.chips}>
          {TITLES.map((t) => (
            <Chip
              key={t}
              label={labels.titles[t]}
              selected={form.title === t}
              onPress={() => patch({ title: t })}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title={d.specialty} />
        <ChoiceGrid
          options={tiles}
          value={form.specialty}
          onChange={(specialty) => patch({ specialty })}
        />
      </View>

      <TextField
        label={d.fee}
        placeholder={d.feePlaceholder}
        keyboardType="number-pad"
        ltr
        value={form.fee}
        onChangeText={(fee) => patch({ fee })}
      />

      <ListSection>
        <SwitchField
          title={d.phoneBooking}
          value={form.bookingByPhone}
          onChange={(bookingByPhone) => patch({ bookingByPhone })}
        />
      </ListSection>
      <TextField
        label={d.bookingPhone}
        helper={d.bookingHelper}
        keyboardType="phone-pad"
        ltr
        value={form.bookingPhone}
        onChangeText={(bookingPhone) => patch({ bookingPhone })}
      />

      <View style={styles.section}>
        <SectionHeader title={d.hours} />
        {form.hours ? (
          <>
            <HoursEditor
              value={form.hours}
              onChange={(hours) => patch({ hours })}
            />
            {!hadHours ? (
              <Button
                label={d.noHours}
                variant="plain"
                onPress={() => patch({ hours: null })}
              />
            ) : null}
          </>
        ) : multiSession ? (
          <AppText variant="bodyLarge" color="ink2">
            {d.splitHours}
          </AppText>
        ) : (
          <Button
            label={d.addHours}
            variant="secondary"
            icon="time-outline"
            onPress={() => patch({ hours: DEFAULT_HOURS })}
          />
        )}
      </View>

      {editing ? (
        <Button
          label={d.remove}
          variant="destructive"
          disabled={busy}
          onPress={() => setConfirming(true)}
        />
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title={d.remove}
        message={d.removeMessage}
        confirmLabel={d.removeConfirm}
        cancelLabel={d.cancel}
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
