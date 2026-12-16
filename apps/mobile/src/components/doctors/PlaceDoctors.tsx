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
import { useDoctorsStrings } from '@/i18n/doctors'
import { DoctorCard } from './DoctorCard'

/**
 * A clinic's doctors (first page). Consumer profile: plain cards. Staff
 * edit screen (`staff`): each card gets an edit button, plus "+ Add doctor".
 */
export function PlaceDoctors({
  placeId,
  staff = false,
}: {
  placeId: string
  staff?: boolean
}) {
  const router = useRouter()
  const t = useDoctorsStrings()
  const query = useDoctors({ placeId })
  const doctors = useMemo(() => flattenDoctors(query.data).items, [query.data])
  const addDoctor = () =>
    router.push({ pathname: '/staff/doctor', params: { placeId } })

  return (
    <View style={styles.wrap}>
      <SectionHeader title={t.sectionTitle} />
      {query.isPending ? (
        <ListSection>
          <SkeletonRow />
          <SkeletonRow />
        </ListSection>
      ) : query.isError ? (
        <ErrorState onRetry={query.refetch} />
      ) : doctors.length === 0 ? (
        <EmptyState
          title={t.noPlaceDoctors}
          icon="people-outline"
        />
      ) : (
        <ListSection>
          {doctors.map((d) => (
            <DoctorCard
              key={d.id}
              doctor={d}
              trailing={
                staff ? (
                  <IconButton
                    icon="create-outline"
                    accessibilityLabel={t.editDoctorA11y}
                    onPress={() =>
                      router.push({
                        pathname: '/staff/doctor',
                        params: { placeId, doctorId: d.id },
                      })
                    }
                  />
                ) : undefined
              }
            />
          ))}
        </ListSection>
      )}
      {staff ? (
        <Button
          variant="secondary"
          label={t.addDoctorButton}
          fullWidth
          onPress={addDoctor}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
})
