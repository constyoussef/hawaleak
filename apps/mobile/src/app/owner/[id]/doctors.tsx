import { useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { EmptyState, ErrorState, ListRow, ListSection, Text } from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { SPECIALTY_META, TITLE_LABEL } from '@/lib/doctors'
import { useOwnerStrings } from '@/i18n/owner'
import { space } from '@/theme'

/** The clinic's doctors. Owners edit fee, booking and hours; staff add and remove. */
export default function OwnerDoctorsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const t = useOwnerStrings()
  const query = useDoctors({ placeId: id })
  const doctors = useMemo(() => flattenDoctors(query.data).items, [query.data])

  if (query.isPending) return <ScreenSkeleton rows={3} />
  if (query.isError)
    return (
      <View style={styles.content}>
        <ErrorState onRetry={query.refetch} />
      </View>
    )

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text variant="label" color="ink2">
          {t.common.myPlace}
        </Text>
        <Text variant="largeHeading" accessibilityRole="header">
          {t.doctors.title}
        </Text>
      </View>
      {doctors.length === 0 ? (
        <EmptyState title={t.doctors.emptyTitle} helper={t.doctors.staffOnlyNote} icon="people-outline" />
      ) : (
        <ListSection footer={t.doctors.staffOnlyNote}>
          {doctors.map((d) => {
            const practice = d.practices.find((p) => p.place.id === id)
            return (
              <ListRow
                key={d.id}
                icon="medkit-outline"
                title={`${TITLE_LABEL[d.title]} ${d.nameAr || d.name}`}
                subtitle={[
                  SPECIALTY_META[d.specialty].label,
                  practice?.fee != null ? t.doctors.feeEgp({ fee: practice.fee }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                chevron
                onPress={() =>
                  router.push({
                    pathname: '/owner/[id]/doctor',
                    params: { id, doctorId: d.id },
                  } as unknown as Href)
                }
              />
            )
          })}
        </ListSection>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({ content: { padding: space.xl, gap: space.xl } })
