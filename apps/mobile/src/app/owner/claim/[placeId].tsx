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
import { space } from '@/theme'

const NEEDS = [
  { icon: 'location-outline', title: 'تكون في المكان', subtitle: 'الصورة والموقع بيتسجلوا وقت التصوير.' },
  { icon: 'camera-outline', title: 'صورة لواجهة المكان', subtitle: 'من الكاميرا مباشرة، مش من المعرض.' },
  { icon: 'call-outline', title: 'رقم المكان شغال', subtitle: 'فريقنا بيتصل بالرقم المسجل للمكان قبل الموافقة.' },
] as const

/** "Claim this place": what is needed, then the photo (camera only) with GPS, then the status screen. */
export default function ClaimPlaceScreen() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>()
  const router = useRouter()
  const qc = useQueryClient()
  const toast = useToast()
  const enabled = useOnlineClaims()
  const { data: place, isLoading } = usePlace(placeId)

  if (!enabled) {
    return (
      <View style={styles.pad}>
        <EmptyState title="طلب الملكية مش متاح دلوقتي" helper="جرّب تاني بعد شوية." icon="time-outline" />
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
        <EmptyState title="المكان غير موجود" icon="help-circle-outline" />
      </View>
    )
  }

  const submit = async ({ photo, note }: { photo?: EvidencePayload; note: string }) => {
    await api.post<{ data: ClaimSummary }>('/claims', { placeId, ...photo, note: note || undefined })
    await qc.invalidateQueries({ queryKey: claimKeys.all })
    toast.show('طلبك اتبعت للمراجعة')
    router.replace('/owner/requests')
  }

  return (
    <EvidenceStep
      submitLabel="ابعت طلب الملكية"
      onSubmit={submit}
      noteLabel="ملاحظة للفريق (اختياري)"
      noteHelper="مثلاً: انت صاحب المكان ولا مديره؟"
      intro={
        <View style={styles.intro}>
          <AppText variant="headline">{`طلب ملكية «${displayName(place)}»`}</AppText>
          <AppText variant="bodyLarge" color="ink2">
            عشان نتأكد إنك صاحب المكان، محتاج:
          </AppText>
          <ListSection>
            {NEEDS.map((n) => (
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
