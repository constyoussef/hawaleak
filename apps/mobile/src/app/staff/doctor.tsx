import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { FONT, radius, useTheme, useThemedStyles, type Theme } from '@/theme'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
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
import {
  SPECIALTIES,
  SPECIALTY_META,
  TITLES,
  TITLE_LABEL,
} from '@/lib/doctors'
import { displayName } from '@/lib/format'
import { DEFAULT_HOURS } from '@/lib/hoursForm'

/** Add or fix a doctor at one clinic (params: placeId, optional doctorId). */
export default function StaffDoctorScreen() {
  const { placeId, doctorId } = useLocalSearchParams<{
    placeId: string
    doctorId?: string
  }>()
  const doctor = useDoctor(doctorId)

  if (doctorId && doctor.isPending) return <LoadingState />
  if (doctorId && (doctor.isError || !doctor.data)) {
    return <ErrorState onRetry={doctor.refetch} />
  }
  return (
    <DoctorForm
      placeId={placeId}
      doctorId={doctorId}
      initial={
        doctor.data ? formFromDoctor(doctor.data, placeId) : EMPTY_DOCTOR_FORM
      }
      multiSession={
        !!doctor.data?.practices
          .find((p) => p.place.id === placeId)
          ?.hours.length &&
        hasMultiSession(
          doctor.data.practices.find((p) => p.place.id === placeId)!.hours,
        )
      }
      hadHours={
        !!doctor.data?.practices.find((p) => p.place.id === placeId)?.hours.length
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
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const place = usePlace(placeId).data
  const save = useSaveDoctor()
  const remove = useRemovePractice()
  const [form, setForm] = useState<DoctorFormState>(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = !!doctorId
  const patch = (p: Partial<DoctorFormState>) => setForm((f) => ({ ...f, ...p }))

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
      Alert.alert('اتحفظ ✓')
      router.back()
    } catch {
      setError('الحفظ فشل. اتأكد من النت وجرّب تاني.')
    } finally {
      setBusy(false)
    }
  }

  const confirmRemove = () => {
    if (!doctorId) return
    Alert.alert('شيل من العيادة', 'الدكتور هيتشال من العيادة دي بس. متأكد؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'شيل',
        style: 'destructive',
        onPress: async () => {
          setBusy(true)
          setError(null)
          try {
            await remove.mutateAsync({ doctorId, placeId })
            router.back()
          } catch {
            setError('مقدرناش نشيله. جرّب تاني.')
          } finally {
            setBusy(false)
          }
        },
      },
    ])
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: editing ? 'تعديل دكتور' : 'إضافة دكتور' }} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {place ? (
          <Text style={styles.note}>العيادة: {displayName(place)}</Text>
        ) : null}

        <Text style={styles.label}>اسم الدكتور *</Text>
        <TextInput
          style={styles.input}
          placeholder="زي ما مكتوب على اليافطة"
          placeholderTextColor={colors.ink3}
          value={form.name}
          onChangeText={(name) => patch({ name })}
        />

        <Text style={styles.label}>اللقب</Text>
        <View style={styles.wrap}>
          {TITLES.map((t) => {
            const on = form.title === t
            return (
              <TouchableOpacity
                key={t}
                style={[styles.chip, on && styles.on]}
                onPress={() => patch({ title: t })}
              >
                <Text style={[styles.chipText, on && { color: colors.onBrand }]}>
                  {TITLE_LABEL[t]}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>

        <Text style={styles.label}>التخصص *</Text>
        <View style={styles.wrap}>
          {SPECIALTIES.map((s) => {
            const on = form.specialty === s
            return (
              <TouchableOpacity
                key={s}
                style={[styles.tile, on && styles.on]}
                onPress={() => patch({ specialty: s })}
              >
                <Ionicons
                  name={SPECIALTY_META[s].icon}
                  size={22}
                  color={on ? colors.onBrand : colors.ink}
                />
                <Text
                  style={[styles.chipText, on && { color: colors.onBrand }]}
                  numberOfLines={1}
                >
                  {SPECIALTY_META[s].label}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>

        <Text style={styles.label}>سعر الكشف (جنيه)</Text>
        <TextInput
          style={styles.input}
          placeholder="مثلاً 200"
          placeholderTextColor={colors.ink3}
          keyboardType="number-pad"
          value={form.fee}
          onChangeText={(fee) => patch({ fee })}
        />

        <View style={styles.switchRow}>
          <Text style={styles.switchText}>الحجز بالتليفون</Text>
          <Switch
            value={form.bookingByPhone}
            onValueChange={(bookingByPhone) => patch({ bookingByPhone })}
            trackColor={{ true: colors.brand }}
          />
        </View>
        <TextInput
          style={styles.input}
          placeholder="رقم الحجز (لو مختلف عن رقم العيادة)"
          placeholderTextColor={colors.ink3}
          keyboardType="phone-pad"
          value={form.bookingPhone}
          onChangeText={(bookingPhone) => patch({ bookingPhone })}
        />

        <Text style={styles.label}>المواعيد</Text>
        {form.hours ? (
          <>
            <HoursEditor
              value={form.hours}
              onChange={(hours) => patch({ hours })}
            />
            {!hadHours ? (
              <TouchableOpacity onPress={() => patch({ hours: null })}>
                <Text style={styles.link}>من غير مواعيد</Text>
              </TouchableOpacity>
            ) : null}
          </>
        ) : multiSession ? (
          <Text style={styles.note}>
            مواعيد الدكتور فيها أكتر من فترة في اليوم — مش بتتعدل من هنا ومش
            هتتغير.
          </Text>
        ) : (
          <TouchableOpacity
            style={styles.bigButton}
            onPress={() => patch({ hours: DEFAULT_HOURS })}
          >
            <Ionicons name="time-outline" size={20} color={colors.accent} />
            <Text style={styles.bigButtonText}>ضيف المواعيد</Text>
          </TouchableOpacity>
        )}

        {editing ? (
          <TouchableOpacity
            style={styles.remove}
            onPress={confirmRemove}
            disabled={busy}
          >
            <Text style={styles.removeText}>شيل من العيادة</Text>
          </TouchableOpacity>
        ) : null}
        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.save, (!formReady(form) || busy) && { opacity: 0.5 }]}
          disabled={!formReady(form) || busy}
          onPress={submit}
        >
          {busy ? (
            <ActivityIndicator color={colors.onBrand} />
          ) : (
            <Text style={styles.saveText}>
              {editing ? 'حفظ التعديلات' : 'حفظ الدكتور'}
            </Text>
          )}
        </TouchableOpacity>
        {!formReady(form) && <Text style={styles.note}>لازم: الاسم والتخصص</Text>}
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    content: { padding: 16, gap: 10, paddingBottom: 40 },
    label: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
      marginTop: 8,
    },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: radius.pill,
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    tile: {
      width: '31%',
      minHeight: 64,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    on: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
    chipText: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    input: {
      minHeight: 50,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      color: t.colors.ink,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 16,
      textAlign: 'right',
    },
    switchRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 4,
    },
    switchText: {
      color: t.colors.ink,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 15,
    },
    note: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 12,
    },
    link: {
      color: t.colors.accent,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    bigButton: {
      minHeight: 52,
      borderRadius: radius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: t.colors.brandSoft,
    },
    bigButtonText: {
      color: t.colors.accent,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 16,
    },
    remove: {
      minHeight: 50,
      marginTop: 12,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: t.colors.danger,
    },
    removeText: {
      color: t.colors.danger,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
    },
    error: {
      color: t.colors.danger,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 14,
      marginTop: 6,
    },
    footer: {
      padding: 16,
      gap: 6,
      borderTopWidth: 1,
      borderTopColor: t.colors.hairline,
      backgroundColor: t.colors.canvas,
    },
    save: {
      height: 54,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveText: {
      color: t.colors.onBrand,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 17,
    },
  })
