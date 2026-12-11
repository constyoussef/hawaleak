import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { useQueryClient } from '@tanstack/react-query'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  ListRow,
  ListSection,
  SectionHeader,
  TextField,
  isIconName,
  useToast,
} from '@/components/ui'
import { ChoiceGrid, type ChoiceOption } from '@/components/staff/ChoiceGrid'
import { FormPage } from '@/components/staff/FormPage'
import { EvidenceStep } from '@/components/owner/EvidenceStep'
import { claimKeys, useOnlineClaims } from '@/hooks/useClaims'
import { useCategories } from '@/hooks/useCategories'
import { api } from '@/lib/api'
import {
  EMPTY_BUSINESS_FORM,
  businessFormReady,
  createDraftBody,
  duplicatesQuery,
  type BusinessForm,
} from '@/lib/addBusiness'
import { ACCURACY_WARN_M } from '@/lib/evidence'
import { formatDistance } from '@/lib/format'
import {
  claimError,
  duplicateMatchesOf,
  type DuplicateMatch,
  type EvidencePayload,
} from '@/lib/ownerClaims'
import { space } from '@/theme'

type Step = 'form' | 'duplicates' | 'evidence'

/**
 * "Add my business": the form, the duplicate check (a match is either the
 * user's place to claim instead, or dismissed as not theirs), the draft, and
 * the photo evidence that sends it for review.
 */
export default function AddBusinessScreen() {
  const router = useRouter()
  const qc = useQueryClient()
  const toast = useToast()
  const enabled = useOnlineClaims()
  const categories = useCategories()
  const [step, setStep] = useState<Step>('form')
  const [form, setForm] = useState<BusinessForm>(EMPTY_BUSINESS_FORM)
  const [matches, setMatches] = useState<DuplicateMatch[]>([])
  const [dismissed, setDismissed] = useState<string[]>([])
  const [businessId, setBusinessId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
  const patch = (p: Partial<BusinessForm>) => setForm((f) => ({ ...f, ...p }))

  if (!enabled) {
    return (
      <View style={styles.pad}>
        <EmptyState title="إضافة نشاط مش متاحة دلوقتي" helper="جرّب تاني بعد شوية." icon="time-outline" />
      </View>
    )
  }

  const locate = async () => {
    setLocating(true)
    setError(null)
    try {
      const perm = await Location.requestForegroundPermissionsAsync()
      if (perm.status !== 'granted') throw new Error('perm')
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest })
      patch({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: Math.round(pos.coords.accuracy ?? 0) })
    } catch {
      setError('مقدرناش ناخد موقعك. شغّل الـ GPS واسمح للأبلكيشن بالموقع.')
    } finally {
      setLocating(false)
    }
  }

  /** Create the draft. The API refuses (409 with the matches) when a shown match was not dismissed. */
  const create = async (notDuplicateOf: string[]) => {
    try {
      const { data } = await api.post<{ data: { businessId: string } }>('/businesses', createDraftBody(form, notDuplicateOf))
      setBusinessId(data.data.businessId)
      await qc.invalidateQueries({ queryKey: claimKeys.all })
      setStep('evidence')
    } catch (e) {
      const found = duplicateMatchesOf(e)
      if (found) {
        setMatches(found)
        setStep('duplicates')
      } else {
        setError(claimError(e))
      }
    }
  }

  const check = async () => {
    if (!businessFormReady(form) || busy) return
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.get<{ items: DuplicateMatch[] }>('/businesses/duplicates', {
        params: duplicatesQuery(form),
      })
      if (data.items.length > 0) {
        setMatches(data.items)
        setDismissed([])
        setStep('duplicates')
      } else {
        await create([])
      }
    } catch (e) {
      setError(claimError(e))
    } finally {
      setBusy(false)
    }
  }

  const continueAnyway = async () => {
    setBusy(true)
    setError(null)
    try {
      await create(matches.map((m) => m.id))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'evidence' && businessId) {
    const submit = async ({ photo, note }: { photo?: EvidencePayload; note: string }) => {
      await api.post(`/businesses/${encodeURIComponent(businessId)}/submit`, { ...photo, note: note || undefined })
      await qc.invalidateQueries({ queryKey: claimKeys.all })
      toast.show('نشاطك اتبعت للمراجعة')
      router.replace('/owner/requests')
    }
    return (
      <EvidenceStep
        submitLabel="ابعت للمراجعة"
        onSubmit={submit}
        noteLabel="ملاحظة للفريق (اختياري)"
        intro="المسودة اتحفظت. كمّل بصورة لواجهة المكان وانت فيه (من الكاميرا مباشرة). فريقنا بيتصل بالرقم اللي كتبته قبل الموافقة. لو مش دلوقتي، تقدر تكمّل بعدين من «طلباتي»."
      />
    )
  }

  if (step === 'duplicates') {
    const allDismissed = matches.every((m) => dismissed.includes(m.id))
    return (
      <FormPage
        error={error}
        footer={
          <Button
            label="كمّل بإضافة نشاطي"
            size="lg"
            fullWidth
            loading={busy}
            disabled={!allDismissed}
            onPress={continueAnyway}
          />
        }
      >
        <View style={styles.block}>
          <AppText variant="sectionHeading" accessibilityRole="header">
            ممكن المكان ده موجود أصلاً
          </AppText>
          <AppText variant="bodyLarge" color="ink2">
            لقينا أماكن قريبة أو برقم قريب من اللي كتبته. لو واحد منهم مكانك، اطلب ملكيته بدل ما تضيفه تاني.
          </AppText>
        </View>
        {matches.map((m) => {
          const isDismissed = dismissed.includes(m.id)
          return (
            <View key={m.id} style={styles.block}>
              <ListSection>
                <ListRow
                  icon="storefront-outline"
                  title={m.nameAr || m.name}
                  subtitle={`${formatDistance(m.distanceM / 1000)} · ${m.reason === 'phone' ? 'نفس رقم التليفون' : 'اسم شبه اسمك'}`}
                />
              </ListSection>
              {isDismissed ? (
                <AppText variant="caption" color="ink2">
                  تمام، ده مش مكانك.
                </AppText>
              ) : (
                <View style={styles.row}>
                  <Button
                    label="ده مكاني، اطلب ملكيته"
                    style={styles.grow}
                    onPress={() => router.push({ pathname: '/owner/claim/[placeId]', params: { placeId: m.id } })}
                  />
                  <Button
                    label="مش مكاني"
                    variant="secondary"
                    onPress={() => setDismissed((d) => [...d, m.id])}
                  />
                </View>
              )}
            </View>
          )
        })}
      </FormPage>
    )
  }

  const inaccurate = (form.accuracyM ?? 0) > ACCURACY_WARN_M
  return (
    <FormPage
      error={error}
      footer={
        <>
          <Button label="كمّل" size="lg" fullWidth loading={busy} disabled={!businessFormReady(form)} onPress={check} />
          {!businessFormReady(form) ? (
            <AppText variant="caption" color="ink2" style={styles.center}>
              لازم: النوع، الاسم بالعربي، الرقم، والموقع
            </AppText>
          ) : null}
        </>
      }
    >
      <AppText variant="bodyLarge" color="ink2">
        ضيف نشاطك على حواليك. بعد المراجعة بيظهر للناس. لازم تكون في المكان وانت بتضيفه.
      </AppText>
      <View style={styles.block}>
        <SectionHeader title="نوع المكان" />
        <ChoiceGrid options={tiles} value={form.categoryId} onChange={(categoryId) => patch({ categoryId })} />
      </View>
      <TextField label="اسم المكان بالعربي" value={form.nameAr} onChangeText={(nameAr) => patch({ nameAr })} />
      <TextField label="الاسم بالإنجليزي (اختياري)" ltr value={form.name} onChangeText={(name) => patch({ name })} />
      <TextField
        label="رقم تليفون المكان"
        helper="فريقنا هيتصل بالرقم ده للتأكد."
        placeholder="01012345678"
        keyboardType="phone-pad"
        ltr
        value={form.phone}
        onChangeText={(phone) => patch({ phone })}
      />
      <View style={styles.block}>
        <SectionHeader title="الموقع" />
        <Button
          label={form.lat !== null ? 'حدّث موقعي' : 'خد موقعي الحالي'}
          variant="secondary"
          icon="locate"
          loading={locating}
          onPress={locate}
        />
        {form.lat !== null ? (
          <AppText variant="caption" color="ink2">
            {`اتسجّل الموقع. الدقة: حوالي ${form.accuracyM ?? 0} متر.`}
          </AppText>
        ) : null}
        {inaccurate ? (
          <Banner variant="warning" message="إشارة الـ GPS ضعيفة. اطلع في مكان مفتوح وحدّث الموقع." />
        ) : null}
      </View>
    </FormPage>
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  block: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
})
