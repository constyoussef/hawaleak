import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams } from 'expo-router'
import { AppText, Chip } from '@/components/ui'
import { DoctorCard } from '@/components/doctors/DoctorCard'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/states/ListStates'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { isSpecialty, specialtyLabel, todayDefaultOn } from '@/lib/doctors'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Doctors list: "بيكشف النهارده" chip (on before 18:00 Cairo), infinite cards. */
export default function DoctorsListScreen() {
  const params = useLocalSearchParams<{
    specialty?: string
    today?: string
    q?: string
  }>()
  const specialty = isSpecialty(params.specialty) ? params.specialty : undefined
  const q = params.q?.trim() || undefined
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const [today, setToday] = useState(
    params.today === '1' ? true : params.today === '0' ? false : todayDefaultOn(),
  )

  const query = useDoctors({ specialty, q, today })
  const { items, usedLocation } = useMemo(
    () => flattenDoctors(query.data),
    [query.data],
  )
  const title = specialty ? specialtyLabel(specialty) : q ? `"${q}"` : 'كل الدكاترة'
  const what = specialty ? `دكاترة ${specialtyLabel(specialty)}` : 'دكاترة'

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title }} />
      <View style={styles.chips}>
        <Chip
          label="بيكشف النهارده"
          selected={today}
          onPress={() => setToday((v) => !v)}
        />
      </View>

      {query.isPending ? (
        <LoadingState />
      ) : query.isError && items.length === 0 ? (
        <ErrorState onRetry={query.refetch} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(d) => d.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <DoctorCard doctor={item} />}
          onRefresh={query.refetch}
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage)
              query.fetchNextPage()
          }}
          ListHeaderComponent={
            !usedLocation && items.length > 0 ? (
              <View style={styles.note}>
                <Ionicons name="location-outline" size={14} color={colors.ink2} />
                <AppText variant="caption" color="ink2">
                  فعّل الموقع علشان نرتّب بالأقرب
                </AppText>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              message={
                today
                  ? `مفيش ${what} بيكشفوا النهارده — جرّب تشيل الفلتر`
                  : `لسه مفيش ${what} متسجلين`
              }
              icon="people-outline"
            />
          }
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <ActivityIndicator color={colors.accent} style={styles.footer} />
            ) : query.isError ? (
              <ErrorState onRetry={query.fetchNextPage} />
            ) : null
          }
        />
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    list: {
      paddingHorizontal: space.lg,
      paddingBottom: space.xxxl,
      gap: space.md,
    },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      paddingBottom: space.xs,
    },
    footer: { paddingVertical: space.lg },
  })
