import { useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Location from 'expo-location'
import type { FieldPlaceInput, PlaceAttributes } from '@hawaleak/types'
import {
  Banner,
  Button,
  ListSection,
  Surface,
  Text,
  isIconName,
  TextField,
} from '@/components/ui'
import { ChoiceGrid, type ChoiceOption } from './ChoiceGrid'
import { PhotoCard } from './PhotoCard'
import { SwitchField } from './SwitchField'
import { FormPage } from './FormPage'
import { attributesPayload, attributesToDraft as attributesFromSaved } from '@/lib/attributeForm'
import { useCategories } from '@/hooks/useCategories'
import { displayName, formatDistance } from '@/lib/format'
import { fieldExtras } from '@/lib/fieldExtras'
import { accessFields, pinFields } from '@/lib/pinAdjust'
import { toWeekly } from '@/lib/hoursForm'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { useNearbyDuplicates } from '@/hooks/useStaffPlaces'
import type { QuickAddDraft } from '@/store/useQuickAddDraft'
import { space, useTheme } from '@/theme'
import { AttributeInputs } from './AttributeInputs'
import { HoursEditor } from './HoursEditor'
import { PinAdjuster } from './PinAdjuster'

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
  /** Page heading and its small line above (defaults to the quick add). */
  title?: string
  kicker?: string
}

/** Section label: label type in ink, a header for screen readers. */
function Kicker({ children }: { children: string }) {
  return (
    <Text variant="label" accessibilityRole="header">
      {children}
    </Text>
  )
}

export function QuickAddForm({
  draft,
  update,
  onSubmit,
  submitLabel,
  editingId,
  saved,
  extra,
  title = 'إضافة سريعة',
  kicker = 'فريق العمل',
}: QuickAddFormProps) {
  const { colors } = useTheme()
  const categories = useCategories()
  const category = categories.find((c) => c.id === draft.categoryId)
  const tiles = useMemo<ChoiceOption<string>[]>(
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
  const [showAccess, setShowAccess] = useState(
    () => !!(draft.landmarkAr?.trim() || draft.accessNotesAr?.trim()),
  )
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
        fixLat: pos.coords.latitude,
        fixLng: pos.coords.longitude,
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
    const pin = pinFields(draft)
    if (!ready || !category || !pin) return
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
        ...pin,
        ...accessFields(draft, !!editingId),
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
    <FormPage
      title={title}
      kicker={kicker}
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
            <Text variant="caption" color="ink2" style={styles.center}>
              لازم: الفئة، الموقع، والاسم
            </Text>
          ) : null}
        </>
      }
    >
      <View style={styles.section}>
        <Kicker>نوع المكان</Kicker>
        <ChoiceGrid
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
        <Kicker>الموقع (وانت واقف على الباب)</Kicker>
        <Surface style={styles.gps}>
          <View style={[styles.gpsDisc, { backgroundColor: inaccurate ? colors.closingSoonSoft : colors.openSoft }]}>
            <Ionicons
              name="location"
              size={20}
              color={inaccurate ? colors.closingSoon : draft.lat !== undefined ? colors.open : colors.ink2}
            />
          </View>
          <View style={styles.gpsTexts}>
            {draft.lat !== undefined ? (
              <>
                <Text variant="bodyLarge" color={inaccurate ? 'closingSoon' : 'ink'}>
                  {draft.accuracyM !== undefined ? `دقة ± ${Math.round(draft.accuracyM)} م` : 'اتسجّل الموقع'}
                </Text>
                <Text variant="caption" color="ink2" style={styles.coords}>
                  {draft.lat.toFixed(5)}, {draft.lng?.toFixed(5)}
                </Text>
              </>
            ) : (
              <Text variant="bodyLarge" color="ink2">
                لسه ما حددناش الموقع
              </Text>
            )}
          </View>
          <Button
            label={draft.lat !== undefined ? 'تحديث الموقع' : 'استخدم موقعي'}
            variant="plain"
            loading={locating}
            onPress={locate}
          />
        </Surface>
        {draft.lat !== undefined && draft.lng !== undefined ? (
          <PinAdjuster
            lat={draft.lat}
            lng={draft.lng}
            fixLat={draft.fixLat}
            fixLng={draft.fixLng}
            accuracyM={draft.accuracyM}
            onMove={(to) => update({ lat: to.lat, lng: to.lng })}
          />
        ) : null}
        {inaccurate ? <Banner variant="warning" message="الإشارة ضعيفة. قرّب من الباب وحدّث الموقع." /> : null}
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
        <Button
          label={showAccess ? 'إخفاء تفاصيل الوصول' : 'تفاصيل الوصول'}
          variant="plain"
          icon={showAccess ? 'chevron-up' : 'chevron-down'}
          accessibilityLabel="تفاصيل الوصول"
          onPress={() => setShowAccess((v) => !v)}
        />
        {showAccess ? (
          <>
            <TextField
              label="علامة مميزة جنبه"
              helper="مثلاً: جنب بنك مصر، قدام الجامع"
              maxLength={120}
              value={draft.landmarkAr ?? ''}
              onChangeText={(landmarkAr) => update({ landmarkAr })}
            />
            <TextField
              label="ملاحظات للوصول"
              helper="مثلاً: الباب من الشارع الجانبي، الدور التاني بالأسانسير"
              multiline
              maxLength={300}
              value={draft.accessNotesAr ?? ''}
              onChangeText={(accessNotesAr) => update({ accessNotesAr })}
            />
          </>
        ) : null}
      </View>

      <View style={styles.section}>
        <Kicker>صورة الواجهة</Kicker>
        <PhotoCard
          uri={draft.photoUri ?? draft.photoUrl}
          emptyLabel="صوّر الواجهة واليافطة"
          onPress={takePhoto}
        />
      </View>

      <View style={styles.section}>
        <TextField
          label="اسم المكان *"
          helper="زي ما مكتوب على اليافطة"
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
          <SwitchField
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
        <Kicker>المواعيد</Kicker>
        <HoursEditor value={draft.hours} onChange={(hours) => update({ hours })} />
      </View>

      <ListSection>
        <SwitchField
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
          <Kicker>صورة المنيو</Kicker>
          <PhotoCard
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
    </FormPage>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  gps: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  gpsDisc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  gpsTexts: { flex: 1 },
  coords: { writingDirection: 'ltr', textAlign: 'left' },
  center: { textAlign: 'center' },
})
