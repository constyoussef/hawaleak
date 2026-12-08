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
  const router = useRouter()
  const { colors } = useTheme()
  const [today, setToday] = useState(
    params.today === '1' ? true : params.today === '0' ? false : todayDefaultOn(),
  )

  const query = useDoctors({ specialty, q, today })
  const { items, usedLocation, total } = useMemo(
    () => flattenDoctors(query.data),
    [query.data],
  )
  const title = specialty ? specialtyLabel(specialty) : q ? `"${q}"` : 'كل الدكاترة'
  const what = specialty ? `دكاترة ${specialtyLabel(specialty)}` : 'دكاترة'

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <ScreenTitle
          title={title}
          subtitle={
            !query.isPending && total > 0 ? `${total} دكتور` : undefined
          }
          onBack={() => router.back()}
        />
        <View style={styles.chips}>
          <Chip
            label="بيكشف النهارده"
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
                    فعّل الموقع علشان نرتّب بالأقرب
                  </AppText>
                </View>
              ) : null
            }
            ListEmptyComponent={
              <EmptyState
                title={
                  today
                    ? `مفيش ${what} بيكشفوا النهارده`
                    : `لسه مفيش ${what} متسجلين`
                }
                helper={today ? 'جرّب تشيل الفلتر علشان تشوف دكاترة أكتر.' : undefined}
                icon="people-outline"
                action={
                  today
                    ? { label: 'شيل الفلتر', onPress: () => setToday(false) }
                    : { label: 'رجوع', onPress: () => router.back() }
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
      paddingHorizontal: space.lg,
      paddingBottom: space.md,
    },
    pad: { paddingHorizontal: space.lg },
    list: { paddingHorizontal: space.lg, paddingBottom: space.xxxl },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      paddingBottom: space.sm,
    },
    footer: { paddingVertical: space.lg },
  })
