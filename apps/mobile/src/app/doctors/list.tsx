import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import {
  AppText,
  Chip,
  EmptyState,
  ErrorState,
  ListSection,
  SkeletonRow,
} from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { ScreenTitle } from '@/components/navigation/ScreenTitle'
import { GroupedItem } from '@/components/places/GroupedItem'
import { DoctorCard } from '@/components/doctors/DoctorCard'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { isSpecialty, specialtyLabel, todayDefaultOn } from '@/lib/doctors'
import { useDoctorsStrings } from '@/i18n/doctors'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Doctors list: "seeing patients today" chip (on before 18:00 Cairo), infinite cards. */
export default function DoctorsListScreen() {
  const params = useLocalSearchParams<{
    specialty?: string
    today?: string
    q?: string
  }>()
  const specialty = isSpecialty(params.specialty) ? params.specialty : undefined
  const q = params.q?.trim() || undefined
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { colors } = useTheme()
  const t = useDoctorsStrings()
  const [today, setToday] = useState(
    params.today === '1' ? true : params.today === '0' ? false : todayDefaultOn(),
  )

  const query = useDoctors({ specialty, q, today })
  const { items, usedLocation, total } = useMemo(
    () => flattenDoctors(query.data),
    [query.data],
  )
  const title = specialty ? specialtyLabel(specialty) : q ? `"${q}"` : t.allDoctorsTitle
  const what = specialty
    ? t.specialtyDoctorsTitle({ specialty: specialtyLabel(specialty) })
    : t.doctorsFallbackNoun

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <ScreenTitle
          title={title}
          subtitle={
            !query.isPending && total > 0 ? t.doctorsCount({ total }) : undefined
          }
          onBack={() => router.back()}
        />
        <View style={styles.chips}>
          <Chip
            label={t.todayChip}
            selected={today}
            onPress={() => setToday((v) => !v)}
          />
        </View>

        {query.isPending ? (
          <View testID="doctors-skeleton" style={styles.pad}>
            <ListSection>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </ListSection>
          </View>
        ) : query.isError && items.length === 0 ? (
          <View style={styles.pad}>
            <ErrorState onRetry={query.refetch} />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(d) => d.id}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <GroupedItem index={index} count={items.length}>
                <DoctorCard doctor={item} />
              </GroupedItem>
            )}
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
                  <Ionicons
                    name="location-outline"
                    size={14}
                    color={colors.ink2}
                  />
                  <AppText variant="caption" color="ink2">
                    {t.locationSortNote}
                  </AppText>
                </View>
              ) : null
            }
            ListEmptyComponent={
              <EmptyState
                title={
                  today
                    ? t.emptyTodayTitle({ what })
                    : t.emptyAllTitle({ what })
                }
                helper={today ? t.emptyHelper : undefined}
                icon="people-outline"
                action={
                  today
                    ? { label: t.clearFilters, onPress: () => setToday(false) }
                    : { label: t.back, onPress: () => router.back() }
                }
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
      </ScreenSafeArea>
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
      paddingHorizontal: space.xl,
      paddingBottom: space.md,
    },
    pad: { paddingHorizontal: space.xl },
    list: { paddingHorizontal: space.xl, paddingBottom: space.xxxl },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      paddingBottom: space.sm,
    },
    footer: { paddingVertical: space.lg },
  })
