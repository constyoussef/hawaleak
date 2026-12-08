import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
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
import { PlaceCard } from '@/components/places/PlaceCard'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { CATEGORY_META, isPlaceType } from '@/lib/categories'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

type ChipKey = 'openNow' | 'open24h' | 'delivery'

/** One list pattern for every place type: title and chips on top, place rows below. */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ type: string; openNow?: string }>()
  const type = isPlaceType(params.type) ? params.type : undefined
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  // "فاتح دلوقتي" is on by default; ?openNow=1 keeps it on explicitly.
  const [filters, setFilters] = useState<Record<ChipKey, boolean>>({
    openNow: params.openNow !== '0',
    open24h: false,
    delivery: false,
  })
  const toggle = (k: ChipKey) => setFilters((f) => ({ ...f, [k]: !f[k] }))
  const anyFilter = filters.openNow || filters.open24h || filters.delivery

  const query = useBrowse({ type, ...filters }, { enabled: !!type })
  const { items, usedLocation, total } = useMemo(
    () => flattenBrowse(query.data),
    [query.data],
  )

  const title = type ? CATEGORY_META[type].label : 'الأماكن'
  const showDelivery =
    type === PlaceType.PHARMACY || type === PlaceType.RESTAURANT

  const clearFilters = () =>
    setFilters({ openNow: false, open24h: false, delivery: false })

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <ScreenTitle
          title={title}
          subtitle={type && !query.isPending && total > 0 ? `${total} مكان` : undefined}
          onBack={() => router.back()}
        />
        <View style={styles.chips}>
          <Chip
            label="فاتح دلوقتي"
            selected={filters.openNow}
            onPress={() => toggle('openNow')}
          />
          {type === PlaceType.PHARMACY ? (
            <Chip
              label="24 ساعة"
              selected={filters.open24h}
              onPress={() => toggle('open24h')}
            />
          ) : null}
          {showDelivery ? (
            <Chip
              label="بيوصّل"
              selected={filters.delivery}
              onPress={() => toggle('delivery')}
            />
          ) : null}
        </View>

        {!type ? (
          <View style={styles.pad}>
            <EmptyState
              title="النوع ده مش موجود."
              icon="help-circle-outline"
              action={{ label: 'رجوع', onPress: () => router.back() }}
            />
          </View>
        ) : query.isPending ? (
          <View testID="category-skeleton" style={styles.pad}>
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
            keyExtractor={(p) => p.id}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <GroupedItem index={index} count={items.length}>
                <PlaceCard place={item} />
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
                title="مفيش أماكن مطابقة"
                helper={
                  anyFilter
                    ? 'جرّب تشيل فلتر علشان تشوف أماكن أكتر.'
                    : 'جرّب تدوّر باسم المكان.'
                }
                icon="funnel-outline"
                action={
                  anyFilter
                    ? { label: 'شيل الفلاتر', onPress: clearFilters }
                    : { label: 'ابحث', onPress: () => router.push('/search') }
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
    list: {
      paddingHorizontal: space.lg,
      paddingBottom: space.xxxl,
    },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      paddingBottom: space.sm,
    },
    footer: { paddingVertical: space.lg },
  })
