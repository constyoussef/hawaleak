import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { space } from '@/theme'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import {
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  ListSection,
  SectionHeader,
  SkeletonRow,
} from '@/components/ui'
import { DoctorCard } from './DoctorCard'

/**
 * A clinic's doctors (first page). Consumer profile: plain cards. Staff
 * edit screen (`staff`): each card gets an edit button, plus "+ ضيف دكتور".
 */
export function PlaceDoctors({
  placeId,
  staff = false,
}: {
  placeId: string
  staff?: boolean
}) {
  const router = useRouter()
  const query = useDoctors({ placeId })
  const doctors = useMemo(() => flattenDoctors(query.data).items, [query.data])
  const addDoctor = () =>
    router.push({ pathname: '/staff/doctor', params: { placeId } })

  return (
    <View style={styles.wrap}>
      <SectionHeader title="الدكاترة" />
      {query.isPending ? (
        <ListSection>
          <SkeletonRow />
          <SkeletonRow />
        </ListSection>
      ) : query.isError ? (
        <ErrorState onRetry={query.refetch} />
      ) : doctors.length === 0 ? (
        <EmptyState
          title="لسه مفيش دكاترة متسجلين هنا"
          icon="people-outline"
        />
      ) : (
        doctors.map((d) => (
          <View key={d.id} style={styles.row}>
            <View style={styles.card}>
              <DoctorCard doctor={d} />
            </View>
            {staff ? (
              <IconButton
                icon="create-outline"
                accessibilityLabel="تعديل الدكتور"
                onPress={() =>
                  router.push({
                    pathname: '/staff/doctor',
                    params: { placeId, doctorId: d.id },
                  })
                }
              />
            ) : null}
          </View>
        ))
      )}
      {staff ? (
        <Button
          variant="secondary"
          label="+ ضيف دكتور"
          fullWidth
          onPress={addDoctor}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  card: { flex: 1 },
})
