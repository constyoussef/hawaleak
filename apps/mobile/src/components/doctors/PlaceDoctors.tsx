import { useMemo } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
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
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const query = useDoctors({ placeId })
  const doctors = useMemo(() => flattenDoctors(query.data).items, [query.data])
  const addDoctor = () =>
    router.push({ pathname: '/staff/doctor', params: { placeId } })

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>الدكاترة</Text>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState onRetry={query.refetch} />
      ) : doctors.length === 0 ? (
        <EmptyState
          message="لسه مفيش دكاترة متسجلين هنا"
          icon="people-outline"
        />
      ) : (
        doctors.map((d) => (
          <View key={d.id} style={styles.row}>
            <View style={styles.card}>
              <DoctorCard doctor={d} />
            </View>
            {staff ? (
              <TouchableOpacity
                style={styles.edit}
                activeOpacity={0.8}
                onPress={() =>
                  router.push({
                    pathname: '/staff/doctor',
                    params: { placeId, doctorId: d.id },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel="تعديل الدكتور"
              >
                <Ionicons name="create-outline" size={22} color={colors.accent} />
              </TouchableOpacity>
            ) : null}
          </View>
        ))
      )}
      {staff ? (
        <TouchableOpacity
          style={styles.add}
          activeOpacity={0.85}
          onPress={addDoctor}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>+ ضيف دكتور</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { gap: space.md },
    title: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 17,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    card: { flex: 1 },
    edit: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    add: {
      minHeight: 50,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    addText: {
      color: t.colors.accent,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
    },
  })
