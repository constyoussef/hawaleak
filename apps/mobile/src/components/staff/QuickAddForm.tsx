import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Location from 'expo-location'
import { PlaceType, type FieldPlaceInput } from '@hawaleak/types'
import {
  AppText,
  Banner,
  Button,
  Chip,
  ListSection,
  SectionHeader,
  TextField,
} from '@/components/ui'
import { ChoiceTiles, type ChoiceTile } from '@/components/forms/ChoiceTiles'
import { PhotoSlot } from '@/components/forms/PhotoSlot'
import { SwitchRow } from '@/components/forms/SwitchRow'
import { FormScreen } from '@/components/layout/FormScreen'
import { CATEGORY_META, categoryColorKey } from '@/lib/categories'
import { displayName, formatDistance } from '@/lib/format'
import { fieldExtras } from '@/lib/fieldExtras'
import { toWeekly } from '@/lib/hoursForm'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { useNearbyDuplicates } from '@/hooks/useStaffPlaces'
import type { QuickAddDraft } from '@/store/useQuickAddDraft'
import { space } from '@/theme'
import { HoursEditor } from './HoursEditor'

/** Pilot types first (Faqous plan), then the rest. */
const TYPE_LABELS: [PlaceType, string][] = [
  [PlaceType.PHARMACY, 'صيدلية'],
  [PlaceType.CLINIC, 'عيادة'],
  [PlaceType.RESTAURANT, 'مطعم'],
  [PlaceType.CAFE, 'كافيه'],
  [PlaceType.BARBERSHOP, 'حلاق'],
  [PlaceType.GYM, 'جيم'],
]
const TYPES: ChoiceTile<PlaceType>[] = TYPE_LABELS.map(([type, label]) => ({
  value: type,
  label,
  icon: CATEGORY_META[type].icon,
  colorKey: categoryColorKey(type),
}))

/** Stored values — must match the admin's OPTIONS.cuisineType (apps/web/admin/src/lib/validations/options.ts). */
const CUISINES = ['مصري', 'إيطالي', 'أمريكي', 'آسيوي', 'بحري', 'مشويات', 'مشكل']

/** GPS accuracy worse than this gets a warning (pins should land on the door). */
const ACCURACY_WARN_M = 30

interface QuickAddFormProps {
  draft: QuickAddDraft
  update: (patch: Partial<QuickAddDraft>) => void
  onSubmit: (input: FieldPlaceInput) => Promise<void>
  submitLabel: string
  /** Edit mode: the place's own id is not a duplicate of itself. */
  editingId?: string
  /** Rendered after the form fields (e.g. a clinic's doctors). */
  extra?: ReactNode
}

export function QuickAddForm({
  draft,
  update,
  onSubmit,
  submitLabel,
  editingId,
  extra,
}: QuickAddFormProps) {
  const [locating, setLocating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dupes = useNearbyDuplicates(draft.lat, draft.lng, draft.type)
  const duplicates = (dupes.data ?? []).filter((p) => p.id !== editingId)

  const locate = async () => {
    setLocating(true)
    setError(null)
    try {
      const perm = await Location.requestForegroundPermissionsAsync()
      if (perm.status !== 'granted') throw new Error('perm')
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
      })
      update({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyM: pos.coords.accuracy ?? undefined,
      })
    } catch {
      setError(
        'مقدرناش ناخد موقعك. اتأكد إن الـ GPS شغال واسمح للأبلكيشن بالموقع.',
      )
    } finally {
      setLocating(false)
    }
  }

  const takePhoto = async () => {
    const uri = await captureStorefront()
    if (uri) update({ photoUri: uri, photoUrl: undefined })
  }

  const takeMenuPhoto = async () => {
    const uri = await captureStorefront()
    if (uri) update({ menuUri: uri, menuUrl: undefined })
  }

  const ready =
    !!draft.type &&
    draft.nameAr.trim().length > 0 &&
    draft.lat !== undefined &&
    draft.lng !== undefined

  const submit = async () => {
    if (
      !ready ||
      !draft.type ||
      draft.lat === undefined ||
      draft.lng === undefined
    )
      return
    setSaving(true)
    setError(null)
    try {
      // Upload first (once): the draft keeps the URL if the save itself fails.
      let photoUrl = draft.photoUrl
      if (draft.photoUri && !photoUrl) {
        photoUrl = await uploadPlacePhoto(draft.photoUri)
        update({ photoUrl })
      }
      let menuUrl = draft.menuUrl
      if (draft.type === PlaceType.RESTAURANT && draft.menuUri && !menuUrl) {
        menuUrl = await uploadPlacePhoto(draft.menuUri)
        update({ menuUrl })
      }
      const weekly = toWeekly(draft.hours)
      await onSubmit({
        type: draft.type,
        name: draft.name.trim() || draft.nameAr.trim(),
        nameAr: draft.nameAr.trim(),
        lat: draft.lat,
        lng: draft.lng,
        phone: draft.phone.trim() || undefined,
        whatsapp:
          (draft.whatsappSameAsPhone ? draft.phone : draft.whatsapp).trim() ||
          undefined,
        coverImage: photoUrl,
        images: photoUrl ? [photoUrl] : undefined,
        hasDelivery: draft.hasDelivery,
        ...(draft.type === PlaceType.PHARMACY && {
          isOpen24Hours: draft.hours.mode === 'always',
          hasBloodPressure: draft.hasBloodPressure,
          hasBloodSugar: draft.hasBloodSugar,
        }),
        ...(draft.type === PlaceType.RESTAURANT &&
          draft.cuisineType && { cuisineType: draft.cuisineType }),
        ...fieldExtras(
          draft,
          draft.type === PlaceType.RESTAURANT ? menuUrl : undefined,
        ),
        hours: { weekly },
      })
    } catch (e) {
      setError(
        (e as Error).message?.startsWith('Photo upload')
          ? 'الصورة مترفعتش. البيانات محفوظة، جرّب تاني.'
          : 'الحفظ فشل. البيانات محفوظة على الموبايل، جرّب تاني لما النت يرجع.',
      )
    } finally {
      setSaving(false)
    }
  }

  const inaccurate = (draft.accuracyM ?? 0) > ACCURACY_WARN_M

  return (
    <FormScreen
      error={error}
      footer={
        <>
          <Button
            label={submitLabel}
            size="lg"
            fullWidth
            loading={saving}
            disabled={!ready}
            onPress={submit}
          />
          {!ready ? (
            <AppText variant="caption" color="ink2" style={styles.center}>
              لازم: النوع، الموقع، والاسم
            </AppText>
          ) : null}
        </>
      }
    >
      <View style={styles.section}>
        <SectionHeader title="نوع المكان" />
        <ChoiceTiles options={TYPES} value={draft.type} onChange={(type) => update({ type })} />
      </View>

      <View style={styles.section}>
        <SectionHeader title="الموقع (وانت واقف على الباب)" />
        <Button
          label={draft.lat !== undefined ? 'تحديث الموقع' : 'استخدم موقعي'}
          variant="secondary"
          icon="locate"
          loading={locating}
          onPress={locate}
        />
        {draft.lat !== undefined ? (
          <AppText variant="caption" color={inaccurate ? 'closingSoon' : 'ink2'}>
            {draft.lat.toFixed(5)}, {draft.lng?.toFixed(5)}
            {draft.accuracyM !== undefined ? ` · دقة ± ${Math.round(draft.accuracyM)} م` : ''}
            {inaccurate ? ' — قرّب من الباب وحدّث' : ''}
          </AppText>
        ) : null}
        {duplicates.length > 0 ? (
          <Banner
            variant="warning"
            message={`فيه مكان قريب بنفس النوع: ${duplicates
              .map((p) => `${displayName(p)} (${formatDistance(p.distanceKm ?? 0)})`)
              .join('، ')}. متأكد إنه مكان تاني؟`}
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader title="صورة الواجهة" />
        <PhotoSlot
          uri={draft.photoUri ?? draft.photoUrl}
          emptyLabel="صوّر الواجهة واليافطة"
          onPress={takePhoto}
        />
      </View>

      <View style={styles.section}>
        <TextField
          label="اسم المكان *"
          placeholder="زي ما مكتوب على اليافطة"
          value={draft.nameAr}
          onChangeText={(nameAr) => update({ nameAr })}
        />
        <TextField
          label="الاسم بالإنجليزي (لو موجود)"
          autoCapitalize="words"
          ltr
          value={draft.name}
          onChangeText={(name) => update({ name })}
        />
      </View>

      <View style={styles.section}>
        <TextField
          label="رقم التليفون"
          placeholder="01xxxxxxxxx"
          keyboardType="phone-pad"
          ltr
          value={draft.phone}
          onChangeText={(phone) => update({ phone })}
        />
        <ListSection>
          <SwitchRow
            title="الواتساب نفس الرقم"
            value={draft.whatsappSameAsPhone}
            onChange={(v) => update({ whatsappSameAsPhone: v })}
          />
        </ListSection>
        {!draft.whatsappSameAsPhone ? (
          <TextField
            label="رقم الواتساب"
            placeholder="01xxxxxxxxx"
            keyboardType="phone-pad"
            ltr
            value={draft.whatsapp}
            onChangeText={(whatsapp) => update({ whatsapp })}
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader title="المواعيد" />
        <HoursEditor value={draft.hours} onChange={(hours) => update({ hours })} />
      </View>

      <ListSection>
        <SwitchRow
          title="بيوصّل للبيت"
          value={draft.hasDelivery}
          onChange={(v) => update({ hasDelivery: v })}
        />
        {draft.type === PlaceType.PHARMACY ? (
          <SwitchRow
            title="قياس ضغط"
            value={draft.hasBloodPressure}
            onChange={(v) => update({ hasBloodPressure: v })}
          />
        ) : null}
        {draft.type === PlaceType.PHARMACY ? (
          <SwitchRow
            title="قياس سكر"
            value={draft.hasBloodSugar}
            onChange={(v) => update({ hasBloodSugar: v })}
          />
        ) : null}
      </ListSection>

      {draft.type === PlaceType.RESTAURANT ? (
        <>
          <View style={styles.section}>
            <SectionHeader title="نوع الأكل" />
            <View style={styles.chips}>
              {CUISINES.map((c) => (
                <Chip
                  key={c}
                  label={c}
                  selected={draft.cuisineType === c}
                  onPress={() =>
                    update({ cuisineType: draft.cuisineType === c ? undefined : c })
                  }
                />
              ))}
            </View>
          </View>
          <View style={styles.section}>
            <SectionHeader title="صورة المنيو" />
            <PhotoSlot
              uri={draft.menuUri ?? draft.menuUrl}
              emptyLabel="صوّر المنيو"
              onPress={takeMenuPhoto}
            />
          </View>
        </>
      ) : null}

      <TextField
        label="بيقدّم إيه؟"
        placeholder="مثلاً: بيتزا، كريب، شاورما"
        multiline
        maxLength={300}
        value={draft.offerings ?? ''}
        onChangeText={(offerings) => update({ offerings })}
      />
      {extra}
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  center: { textAlign: 'center' },
})
