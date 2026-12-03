import { useMemo } from 'react'
import { ScrollView } from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { MenuRow } from '@/components/owner/OwnerUI'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
import { AppText } from '@/components/ui'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { SPECIALTY_META, TITLE_LABEL } from '@/lib/doctors'
import { space } from '@/theme'

/** The clinic's doctors. Owners edit fee, booking and hours; staff add and remove. */
export default function OwnerDoctorsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const query = useDoctors({ placeId: id })
  const doctors = useMemo(() => flattenDoctors(query.data).items, [query.data])

  if (query.isPending) return <LoadingState />
  if (query.isError) return <ErrorState onRetry={query.refetch} />

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md }}>
      {doctors.length === 0 ? (
        <EmptyState message="لسه مفيش دكاترة متسجلين هنا" icon="people-outline" />
      ) : (
        doctors.map((d) => {
          const practice = d.practices.find((p) => p.place.id === id)
          return (
            <MenuRow
              key={d.id}
              icon="medkit-outline"
              label={`${TITLE_LABEL[d.title]} ${d.nameAr || d.name}`}
              sub={[SPECIALTY_META[d.specialty].label, practice?.fee != null ? `${practice.fee} جنيه` : null]
                .filter(Boolean)
                .join(' · ')}
              onPress={() =>
                router.push({
                  pathname: '/owner/[id]/doctor',
                  params: { id, doctorId: d.id },
                } as unknown as Href)
              }
            />
          )
        })
      )}
      <AppText variant="label" color="ink2" style={{ textAlign: 'center', marginTop: space.md }}>
        عشان تضيف أو تشيل دكتور كلم فريق حواليك
      </AppText>
    </ScrollView>
  )
}
