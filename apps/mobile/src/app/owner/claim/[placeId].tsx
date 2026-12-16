import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { AppText, EmptyState, ListRow, ListSection, Skeleton, useToast } from '@/components/ui'
import { EvidenceStep } from '@/components/owner/EvidenceStep'
import { claimKeys, useOnlineClaims } from '@/hooks/useClaims'
import { usePlace } from '@/hooks/usePlaces'
import { api } from '@/lib/api'
import { displayName } from '@/lib/format'
import type { ClaimSummary, EvidencePayload } from '@/lib/ownerClaims'
import { useOwnerStrings } from '@/i18n/owner'
import { space } from '@/theme'

/** "Claim this place": what is needed, then the photo (camera only) with GPS, then the status screen. */
export default function ClaimPlaceScreen() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>()
  const router = useRouter()
  const qc = useQueryClient()
  const toast = useToast()
  const t = useOwnerStrings()
  const enabled = useOnlineClaims()
  const { data: place, isLoading } = usePlace(placeId)
  const needs = [
    { icon: 'location-outline', title: t.claim.needAtPlaceTitle, subtitle: t.claim.needAtPlaceSubtitle },
    { icon: 'camera-outline', title: t.claim.needPhotoTitle, subtitle: t.claim.needPhotoSubtitle },
    { icon: 'call-outline', title: t.claim.needPhoneTitle, subtitle: t.claim.needPhoneSubtitle },
  ] as const

  if (!enabled) {
    return (
      <View style={styles.pad}>
        <EmptyState title={t.claim.disabledTitle} helper={t.claim.disabledHelper} icon="time-outline" />
      </View>
    )
  }
  if (isLoading) {
    return (
      <View style={styles.pad}>
        <Skeleton height={120} />
      </View>
    )
  }
  if (!place) {
    return (
      <View style={styles.pad}>
        <EmptyState title={t.claim.notFoundTitle} icon="help-circle-outline" />
      </View>
    )
  }

  const submit = async ({ photo, note }: { photo?: EvidencePayload; note: string }) => {
    await api.post<{ data: ClaimSummary }>('/claims', { placeId, ...photo, note: note || undefined })
    await qc.invalidateQueries({ queryKey: claimKeys.all })
    toast.show(t.claim.sentToast)
    router.replace('/owner/requests')
  }

  return (
    <EvidenceStep
      submitLabel={t.claim.submitLabel}
      onSubmit={submit}
      noteLabel={t.common.noteForTeamLabel}
      noteHelper={t.claim.noteHelper}
      intro={
        <View style={styles.intro}>
          <AppText variant="headline">{t.claim.heading({ name: displayName(place) })}</AppText>
          <AppText variant="bodyLarge" color="ink2">
            {t.claim.introBody}
          </AppText>
          <ListSection>
            {needs.map((n) => (
              <ListRow key={n.title} icon={n.icon} title={n.title} subtitle={n.subtitle} />
            ))}
          </ListSection>
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  intro: { gap: space.md },
})
