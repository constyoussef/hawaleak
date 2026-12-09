import { useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Location from 'expo-location'
import type { FieldPlaceInput, PlaceAttributes } from '@hawaleak/types'
import {
  AppText,
  Banner,
  Button,
  ListSection,
  isIconName,
  SectionHeader,
  TextField,
} from '@/components/ui'
import { ChoiceTiles, type ChoiceTile } from '@/components/forms/ChoiceTiles'
import { PhotoSlot } from '@/components/forms/PhotoSlot'
import { SwitchRow } from '@/components/forms/SwitchRow'
import { FormScreen } from '@/components/layout/FormScreen'
import { attributesPayload, attributesToDraft as attributesFromSaved } from '@/lib/attributeForm'
import { useCategories } from '@/hooks/useCategories'
import { displayName, formatDistance } from '@/lib/format'
import { fieldExtras } from '@/lib/fieldExtras'
import { toWeekly } from '@/lib/hoursForm'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { useNearbyDuplicates } from '@/hooks/useStaffPlaces'
import type { QuickAddDraft } from '@/store/useQuickAddDraft'
import { space } from '@/theme'
import { AttributeInputs } from './AttributeInputs'
import { HoursEditor } from './HoursEditor'

/** GPS accuracy worse than this gets a warning (pins should land on the door). */
const ACCURACY_WARN_M = 30

interface QuickAddFormProps {
  draft: QuickAddDraft
  update: (patch: Partial<QuickAddDraft>) => void
  onSubmit: (input: FieldPlaceInput) => Promise<void>
  submitLabel: string
  /** Edit mode: the place's own id is not a duplicate of itself. */
  editingId?: string
  /** Edit mode: the place's category and saved fields (only changes are sent). */
  saved?: { categoryId: string; attributes: PlaceAttributes }
  /** Rendered after the form fields (e.g. a clinic's doctors). */
  extra?: ReactNode
}

export function QuickAddForm({
  draft,
  update,
  onSubmit,
  submitLabel,
  editingId,
  saved,
  extra,
}: QuickAddFormProps) {
  const categories = useCategories()
  const category = categories.find((c) => c.id === draft.categoryId)
  const tiles = useMemo<ChoiceTile<string>[]>(
    () =>
      [...categories]
        .sort((a, b) => a.sort - b.sort)
        .map((c) => ({
          value: c.id,
          label: c.nameAr,
          icon: isIconName(c.icon) ? c.icon : 'ellipse-outline',
          colorKey: c.colorKey,
        })),
    [categories],
  )
  // A menu photo is a restaurant thing (the only built-in that had one).
  const hasMenu = category?.slug === 'restaurant'
  const [locating, setLocating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dupes = useNearbyDuplicates(draft.lat, draft.lng, category?.slug)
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
    !!category &&
    draft.nameAr.trim().length > 0 &&
    draft.lat !== undefined &&
    draft.lng !== undefined

  const submit = async () => {
    if (
      !ready ||
      !category ||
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
      if (hasMenu && draft.menuUri && !menuUrl) {
        menuUrl = await uploadPlacePhoto(draft.menuUri)
        update({ menuUrl })
      }
      const weekly = toWeekly(draft.hours)
      // A new place, or one moved to another category, sends every set field.
      const sameCategory = saved?.categoryId === category.id
      await onSubmit({
        categoryId: category.id,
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
        isOpen24Hours: draft.hours.mode === 'always',
        attributes: attributesPayload(
          category.attributes,
          sameCategory ? saved?.attributes : {},
          draft.attributes ?? {},
        ),
        ...fieldExtras(draft, hasMenu ? menuUrl : undefined),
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
              لازم: الفئة، الموقع، والاسم
            </AppText>
          ) : null}
        </>
      }
    >
      <View style={styles.section}>
        <SectionHeader title="نوع المكان" />
        <ChoiceTiles
          options={tiles}
          value={draft.categoryId}
          onChange={(categoryId) =>
            // Fields belong to a category: switching starts them fresh, except
            // when switching back to the saved one.
            update({
              categoryId,
              attributes: categoryId === saved?.categoryId ? attributesFromSaved(saved.attributes) : {},
            })
          }
        />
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
      </ListSection>

      {category ? (
        <AttributeInputs
          definitions={category.attributes}
          value={draft.attributes ?? {}}
          onChange={(key, v) => {
            const { [key]: _old, ...rest } = draft.attributes ?? {}
            update({ attributes: v === undefined ? rest : { ...rest, [key]: v } })
          }}
        />
      ) : null}

      {hasMenu ? (
        <View style={styles.section}>
          <SectionHeader title="صورة المنيو" />
          <PhotoSlot
            uri={draft.menuUri ?? draft.menuUrl}
            emptyLabel="صوّر المنيو"
            onPress={takeMenuPhoto}
          />
        </View>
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
  center: { textAlign: 'center' },
})
