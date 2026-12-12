import { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { PublicDoctor } from '@hawaleak/types'
import { AppText, Banner, Button, Surface, TextField } from '@/components/ui'
import { SAVE_FAILED_MESSAGE, listClinicDoctors, saveErrorMessage, setBranchPractice } from '@/lib/ownerApi'
import { buildPracticeInput, formFromDoctor, type PracticeFormState } from '@/lib/doctorForm'
import { phoneProblem, cleanPhone } from '@/lib/ownerPayload'
import { space } from '@/theme'
import { Section } from './Section'
import { SwitchRow } from './SwitchRow'
import { useSaver } from './useSaver'

export const DOCTORS_TEXT = {
  title: 'الدكاترة',
  none: 'لسه مفيش دكاترة متسجلين هنا',
  staffOnly: 'عشان تضيف أو تشيل دكتور كلم فريق حواليك.',
  loadFailed: 'مقدرناش نحمّل الدكاترة. جرّب تاني.',
  fee: 'سعر الكشف (جنيه)',
  byPhone: 'الحجز بالتليفون',
  bookingPhone: 'رقم الحجز',
  bookingHelp: 'لو مختلف عن رقم العيادة.',
  save: 'حفظ',
} as const

/** Clinics only: each doctor's fee and booking at this branch (PUT /owner/places/:id/doctors/:doctorId). */
export function DoctorsSection({ placeId, canEdit }: { placeId: string; canEdit: boolean }) {
  const [doctors, setDoctors] = useState<PublicDoctor[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    listClinicDoctors(placeId)
      .then((d) => alive && setDoctors(d))
      .catch((e) => alive && setError(saveErrorMessage(e) === SAVE_FAILED_MESSAGE ? DOCTORS_TEXT.loadFailed : saveErrorMessage(e)))
    return () => {
      alive = false
    }
  }, [placeId])

  return (
    <Section title={DOCTORS_TEXT.title} hint={DOCTORS_TEXT.staffOnly} error={error}>
      {doctors === null && !error ? (
        <AppText variant="body" tone="ink2">
          جاري التحميل…
        </AppText>
      ) : null}
      {doctors?.length === 0 ? (
        <AppText variant="body" tone="ink2">
          {DOCTORS_TEXT.none}
        </AppText>
      ) : null}
      {doctors?.map((d) => (
        <DoctorCard key={d.id} placeId={placeId} doctor={d} canEdit={canEdit} />
      ))}
    </Section>
  )
}

function DoctorCard({ placeId, doctor, canEdit }: { placeId: string; doctor: PublicDoctor; canEdit: boolean }) {
  const saver = useSaver()
  const [form, setForm] = useState<PracticeFormState>(() => formFromDoctor(doctor, placeId))
  const patch = (p: Partial<PracticeFormState>) => setForm((f) => ({ ...f, ...p }))
  const problem = phoneProblem(form.bookingPhone)
  return (
    <Surface style={{ gap: space.md }}>
      <AppText variant="headline">{doctor.nameAr || doctor.name}</AppText>
      <TextField
        label={DOCTORS_TEXT.fee}
        disabled={!canEdit}
        placeholder="مثلاً 200"
        keyboardType="number-pad"
        style={{ writingDirection: 'ltr', textAlign: 'left' }}
        value={form.fee}
        onChangeText={(fee) => patch({ fee })}
      />
      <SwitchRow
        title={DOCTORS_TEXT.byPhone}
        value={form.bookingByPhone}
        onChange={canEdit ? (bookingByPhone) => patch({ bookingByPhone }) : () => undefined}
      />
      <TextField
        label={`${DOCTORS_TEXT.bookingPhone} (${DOCTORS_TEXT.bookingHelp})`}
        disabled={!canEdit}
        keyboardType="phone-pad"
        style={{ writingDirection: 'ltr', textAlign: 'left' }}
        value={form.bookingPhone}
        onChangeText={(bookingPhone) => patch({ bookingPhone })}
      />
      {problem ? (
        <AppText variant="caption" tone="danger">
          {problem}
        </AppText>
      ) : null}
      {saver.error ? <Banner variant="warning" message={saver.error} /> : null}
      {saver.saved && !saver.error ? <Banner variant="success" message={saver.saved} /> : null}
      {canEdit ? (
        <View>
          <Button
            label={DOCTORS_TEXT.save}
            loading={saver.saving}
            disabled={!!problem}
            onPress={() =>
              void saver.run(() =>
                setBranchPractice(
                  placeId,
                  doctor.id,
                  buildPracticeInput({ ...form, bookingPhone: cleanPhone(form.bookingPhone) }),
                ),
              )
            }
          />
        </View>
      ) : null}
    </Surface>
  )
}
