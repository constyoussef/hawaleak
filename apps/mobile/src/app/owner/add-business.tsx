import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { useQueryClient } from '@tanstack/react-query'
import { useLocale } from '@hawaleak/i18n'
import { useOwnerStrings } from '@/i18n/owner'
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
  const { locale } = useLocale()
  const t = useOwnerStrings()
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
          label: locale === 'en' ? c.nameEn || c.nameAr : c.nameAr,
          icon: isIconName(c.icon) ? c.icon : 'ellipse-outline',
          colorKey: c.colorKey,
        })),
    [categories, locale],
  )
  const patch = (p: Partial<BusinessForm>) => setForm((f) => ({ ...f, ...p }))

  if (!enabled) {
    return (
      <View style={styles.pad}>
        <EmptyState title={t.addBusiness.disabledTitle} helper={t.addBusiness.disabledHelper} icon="time-outline" />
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
      setError(t.addBusiness.locationError)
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
      toast.show(t.addBusiness.sentToast)
      router.replace('/owner/requests')
    }
    return (
      <EvidenceStep
        submitLabel={t.common.sendForReview}
        onSubmit={submit}
        noteLabel={t.common.noteForTeamLabel}
        intro={t.addBusiness.evidenceIntro}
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
            label={t.addBusiness.continueAddingButton}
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
            {t.addBusiness.duplicatesTitle}
          </AppText>
          <AppText variant="bodyLarge" color="ink2">
            {t.addBusiness.duplicatesBody}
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
                  subtitle={t.addBusiness.matchMeta({
                    distance: formatDistance(m.distanceM / 1000),
                    reason: m.reason === 'phone' ? t.addBusiness.matchPhoneReason : t.addBusiness.matchNameReason,
                  })}
                />
              </ListSection>
              {isDismissed ? (
                <AppText variant="caption" color="ink2">
                  {t.addBusiness.dismissedNote}
                </AppText>
              ) : (
                <View style={styles.row}>
                  <Button
                    label={t.addBusiness.thisIsMineButton}
                    style={styles.grow}
                    onPress={() => router.push({ pathname: '/owner/claim/[placeId]', params: { placeId: m.id } })}
                  />
                  <Button
                    label={t.addBusiness.notMineButton}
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
          <Button label={t.addBusiness.continueButton} size="lg" fullWidth loading={busy} disabled={!businessFormReady(form)} onPress={check} />
          {!businessFormReady(form) ? (
            <AppText variant="caption" color="ink2" style={styles.center}>
              {t.addBusiness.requiredHint}
            </AppText>
          ) : null}
        </>
      }
    >
      <AppText variant="bodyLarge" color="ink2">
        {t.addBusiness.formIntro}
      </AppText>
      <View style={styles.block}>
        <SectionHeader title={t.addBusiness.categoryHeading} />
        <ChoiceGrid options={tiles} value={form.categoryId} onChange={(categoryId) => patch({ categoryId })} />
      </View>
      <TextField label={t.addBusiness.nameArLabel} value={form.nameAr} onChangeText={(nameAr) => patch({ nameAr })} />
      <TextField label={t.addBusiness.nameEnLabel} ltr value={form.name} onChangeText={(name) => patch({ name })} />
      <TextField
        label={t.addBusiness.phoneLabel}
        helper={t.addBusiness.phoneHelper}
        placeholder="01012345678"
        keyboardType="phone-pad"
        ltr
        value={form.phone}
        onChangeText={(phone) => patch({ phone })}
      />
      <View style={styles.block}>
        <SectionHeader title={t.addBusiness.locationHeading} />
        <Button
          label={form.lat !== null ? t.addBusiness.updateLocationButton : t.addBusiness.getLocationButton}
          variant="secondary"
          icon="locate"
          loading={locating}
          onPress={locate}
        />
        {form.lat !== null ? (
          <AppText variant="caption" color="ink2">
            {t.addBusiness.locationRecorded({ accuracy: form.accuracyM ?? 0 })}
          </AppText>
        ) : null}
        {inaccurate ? (
          <Banner variant="warning" message={t.addBusiness.gpsWeakWarning} />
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
