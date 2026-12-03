import { useState } from 'react'
import { Alert, ScrollView, Switch, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { PublicDoctor } from '@hawaleak/types'
import { BigButton, Field, FormFooter } from '@/components/owner/OwnerUI'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { AppText } from '@/components/ui'
import { useDoctor } from '@/hooks/useDoctors'
import { useSetOwnerPractice } from '@/hooks/useOwner'
import { buildPracticeInput, formFromDoctor, hasMultiSession, type DoctorFormState } from '@/lib/doctorForm'
import { DEFAULT_HOURS } from '@/lib/hoursForm'
import { cleanPhone, phoneProblem } from '@/lib/ownerPayload'
import { space, useTheme } from '@/theme'

/** One doctor's fee, booking and hours at the owner's clinic. */
export default function OwnerDoctorScreen() {
  const { id, doctorId } = useLocalSearchParams<{ id: string; doctorId: string }>()
  const doctor = useDoctor(doctorId)
  if (doctor.isPending) return <LoadingState />
  if (doctor.isError || !doctor.data) return <ErrorState onRetry={doctor.refetch} />
  return <PracticeForm placeId={id} doctor={doctor.data} />
}

function PracticeForm({ placeId, doctor }: { placeId: string; doctor: PublicDoctor }) {
  const { colors } = useTheme()
  const router = useRouter()
  const save = useSetOwnerPractice(placeId)
  const rows = doctor.practices.find((p) => p.place.id === placeId)?.hours ?? []
  const multiSession = hasMultiSession(rows)
  const [form, setForm] = useState<DoctorFormState>(() => formFromDoctor(doctor, placeId))
  const patch = (p: Partial<DoctorFormState>) => setForm((f) => ({ ...f, ...p }))
  const problem = phoneProblem(form.bookingPhone)

  const submit = () => {
    const input = buildPracticeInput(
      { ...form, bookingPhone: cleanPhone(form.bookingPhone) },
      'edit',
    )
    save.mutate(
      { doctorId: doctor.id, input },
      {
        onSuccess: () => {
          Alert.alert('اتحفظ ✓')
          router.back()
        },
        onError: () => Alert.alert('الحفظ فشل', 'اتأكد من النت وجرّب تاني.'),
      },
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }} keyboardShouldPersistTaps="handled">
        <AppText variant="title">{doctor.nameAr || doctor.name}</AppText>
        <Field
          label="سعر الكشف (جنيه)"
          placeholder="مثلاً 200"
          keyboardType="number-pad"
          value={form.fee}
          onChangeText={(fee) => patch({ fee })}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
          <AppText variant="headline">الحجز بالتليفون</AppText>
          <Switch
            value={form.bookingByPhone}
            onValueChange={(bookingByPhone) => patch({ bookingByPhone })}
            trackColor={{ true: colors.brand }}
          />
        </View>
        <Field
          label="رقم الحجز"
          hint={problem ?? 'لو مختلف عن رقم العيادة'}
          keyboardType="phone-pad"
          value={form.bookingPhone}
          onChangeText={(bookingPhone) => patch({ bookingPhone })}
        />
        <AppText variant="headline">مواعيد الدكتور</AppText>
        {multiSession ? (
          <AppText variant="label" color="ink2">
            مواعيده فيها أكتر من فترة في اليوم — كلم فريق حواليك لتعديلها.
          </AppText>
        ) : form.hours ? (
          <HoursEditor value={form.hours} onChange={(hours) => patch({ hours })} />
        ) : (
          <BigButton label="ضيف المواعيد" tone="soft" onPress={() => patch({ hours: DEFAULT_HOURS })} />
        )}
      </ScrollView>
      <FormFooter>
        <BigButton label="حفظ" onPress={submit} busy={save.isPending} disabled={!!problem} />
      </FormFooter>
    </View>
  )
}
