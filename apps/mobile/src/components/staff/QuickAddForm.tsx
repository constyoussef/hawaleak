import { useState } from 'react'
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Location from 'expo-location'
import { PlaceType, type FieldPlaceInput } from '@hawaleak/types'
import { FONT, radius, useTheme, useThemedStyles, type Theme } from '@/theme'
import { displayName, formatDistance } from '@/lib/format'
import { fieldExtras } from '@/lib/fieldExtras'
import { toWeekly } from '@/lib/hoursForm'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { useNearbyDuplicates } from '@/hooks/useStaffPlaces'
import type { QuickAddDraft } from '@/store/useQuickAddDraft'
import { HoursEditor } from './HoursEditor'

/** Pilot types first (Faqous plan), then the rest. */
const TYPES: { type: PlaceType; label: string; icon: string }[] = [
  { type: PlaceType.PHARMACY, label: 'صيدلية', icon: 'medkit' },
  { type: PlaceType.CLINIC, label: 'عيادة', icon: 'medical' },
  { type: PlaceType.RESTAURANT, label: 'مطعم', icon: 'restaurant' },
  { type: PlaceType.CAFE, label: 'كافيه', icon: 'cafe' },
  { type: PlaceType.BARBERSHOP, label: 'حلاق', icon: 'cut' },
  { type: PlaceType.GYM, label: 'جيم', icon: 'barbell' },
]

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
  extra?: React.ReactNode
}

export function QuickAddForm({
  draft,
  update,
  onSubmit,
  submitLabel,
  editingId,
  extra,
}: QuickAddFormProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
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

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Type */}
        <Text style={styles.label}>نوع المكان</Text>
        <View style={styles.types}>
          {TYPES.map((t) => {
            const on = draft.type === t.type
            return (
              <TouchableOpacity
                key={t.type}
                style={[styles.typeTile, on && styles.typeTileOn]}
                onPress={() => update({ type: t.type })}
              >
                <Ionicons
                  name={t.icon as any}
                  size={24}
                  color={on ? colors.onBrand : colors.ink}
                />
                <Text
                  style={[styles.typeText, on && { color: colors.onBrand }]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>

        {/* 2. Location */}
        <Text style={styles.label}>الموقع (وانت واقف على الباب)</Text>
        <TouchableOpacity
          style={styles.bigButton}
          onPress={locate}
          disabled={locating}
        >
          {locating ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <Ionicons name="locate" size={20} color={colors.accent} />
          )}
          <Text style={styles.bigButtonText}>
            {draft.lat !== undefined ? 'تحديث الموقع' : 'استخدم موقعي'}
          </Text>
        </TouchableOpacity>
        {draft.lat !== undefined && (
          <Text
            style={[
              styles.note,
              (draft.accuracyM ?? 0) > ACCURACY_WARN_M && {
                color: colors.warning,
              },
            ]}
          >
            {draft.lat.toFixed(5)}, {draft.lng?.toFixed(5)}
            {draft.accuracyM !== undefined
              ? ` · دقة ± ${Math.round(draft.accuracyM)} م`
              : ''}
            {(draft.accuracyM ?? 0) > ACCURACY_WARN_M
              ? ' — قرّب من الباب وحدّث'
              : ''}
          </Text>
        )}
        {duplicates.length > 0 && (
          <View style={styles.dupe}>
            <Ionicons name="alert-circle" size={18} color={colors.warning} />
            <Text style={styles.dupeText}>
              فيه مكان قريب بنفس النوع:{' '}
              {duplicates
                .map(
                  (p) =>
                    `${displayName(p)} (${formatDistance(p.distanceKm ?? 0)})`,
                )
                .join('، ')}
              . متأكد إنه مكان تاني؟
            </Text>
          </View>
        )}

        {/* 3. Photo */}
        <Text style={styles.label}>صورة الواجهة</Text>
        <TouchableOpacity style={styles.photo} onPress={takePhoto}>
          {draft.photoUri || draft.photoUrl ? (
            <Image
              source={{ uri: draft.photoUri ?? draft.photoUrl }}
              style={styles.photoImg}
            />
          ) : (
            <>
              <Ionicons name="camera" size={28} color={colors.ink2} />
              <Text style={styles.note}>صوّر الواجهة واليافطة</Text>
            </>
          )}
        </TouchableOpacity>

        {/* 4. Name */}
        <Text style={styles.label}>اسم المكان *</Text>
        <TextInput
          style={styles.input}
          placeholder="زي ما مكتوب على اليافطة"
          placeholderTextColor={colors.ink3}
          value={draft.nameAr}
          onChangeText={(nameAr) => update({ nameAr })}
        />
        <TextInput
          style={styles.input}
          placeholder="الاسم بالإنجليزي (لو موجود)"
          placeholderTextColor={colors.ink3}
          autoCapitalize="words"
          value={draft.name}
          onChangeText={(name) => update({ name })}
        />

        {/* 5. Phones */}
        <Text style={styles.label}>رقم التليفون</Text>
        <TextInput
          style={styles.input}
          placeholder="01xxxxxxxxx"
          placeholderTextColor={colors.ink3}
          keyboardType="phone-pad"
          value={draft.phone}
          onChangeText={(phone) => update({ phone })}
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>الواتساب نفس الرقم</Text>
          <Switch
            value={draft.whatsappSameAsPhone}
            onValueChange={(v) => update({ whatsappSameAsPhone: v })}
            trackColor={{ true: colors.brand }}
          />
        </View>
        {!draft.whatsappSameAsPhone && (
          <TextInput
            style={styles.input}
            placeholder="رقم الواتساب"
            placeholderTextColor={colors.ink3}
            keyboardType="phone-pad"
            value={draft.whatsapp}
            onChangeText={(whatsapp) => update({ whatsapp })}
          />
        )}

        {/* 6. Hours */}
        <Text style={styles.label}>المواعيد</Text>
        <HoursEditor
          value={draft.hours}
          onChange={(hours) => update({ hours })}
        />

        {/* 7. Delivery + type extras */}
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>بيوصّل للبيت</Text>
          <Switch
            value={draft.hasDelivery}
            onValueChange={(v) => update({ hasDelivery: v })}
            trackColor={{ true: colors.brand }}
          />
        </View>
        {draft.type === PlaceType.PHARMACY && (
          <>
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>قياس ضغط</Text>
              <Switch
                value={draft.hasBloodPressure}
                onValueChange={(v) => update({ hasBloodPressure: v })}
                trackColor={{ true: colors.brand }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>قياس سكر</Text>
              <Switch
                value={draft.hasBloodSugar}
                onValueChange={(v) => update({ hasBloodSugar: v })}
                trackColor={{ true: colors.brand }}
              />
            </View>
          </>
        )}
        {draft.type === PlaceType.RESTAURANT && (
          <>
            <Text style={styles.label}>نوع الأكل</Text>
            <View style={styles.types}>
              {CUISINES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.chip,
                    draft.cuisineType === c && styles.typeTileOn,
                  ]}
                  onPress={() =>
                    update({
                      cuisineType: draft.cuisineType === c ? undefined : c,
                    })
                  }
                >
                  <Text
                    style={[
                      styles.typeText,
                      draft.cuisineType === c && { color: colors.onBrand },
                    ]}
                  >
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>صورة المنيو</Text>
            <TouchableOpacity style={styles.photo} onPress={takeMenuPhoto}>
              {draft.menuUri || draft.menuUrl ? (
                <Image
                  source={{ uri: draft.menuUri ?? draft.menuUrl }}
                  style={styles.photoImg}
                />
              ) : (
                <>
                  <Ionicons name="camera" size={28} color={colors.ink2} />
                  <Text style={styles.note}>صوّر المنيو</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
        <Text style={styles.label}>بيقدّم إيه؟</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="مثلاً: بيتزا، كريب، شاورما"
          placeholderTextColor={colors.ink3}
          multiline
          maxLength={300}
          value={draft.offerings ?? ''}
          onChangeText={(offerings) => update({ offerings })}
        />
        {extra}
        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>

      {/* 8. Save — solid brand, always reachable */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.save, (!ready || saving) && { opacity: 0.5 }]}
          disabled={!ready || saving}
          onPress={submit}
        >
          {saving ? (
            <ActivityIndicator color={colors.onBrand} />
          ) : (
            <Text style={styles.saveText}>{submitLabel}</Text>
          )}
        </TouchableOpacity>
        {!ready && <Text style={styles.note}>لازم: النوع، الموقع، والاسم</Text>}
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
    types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    typeTile: {
      width: '31%',
      minHeight: 72,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    typeTileOn: {
      backgroundColor: t.colors.brand,
      borderColor: t.colors.brand,
    },
    typeText: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    chip: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: radius.pill,
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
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
    note: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 12,
    },
    dupe: {
      flexDirection: 'row',
      gap: 8,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface2,
    },
    dupeText: {
      flex: 1,
      color: t.colors.ink,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    photo: {
      height: 150,
      borderRadius: radius.lg,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      borderStyle: 'dashed',
    },
    photoImg: { width: '100%', height: '100%' },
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
    multiline: { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' },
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
