import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { AppText, Chip } from '@/components/ui'
import { PlaceCard } from '@/components/places/PlaceCard'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/states/ListStates'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { CATEGORY_META, isPlaceType } from '@/lib/categories'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

type ChipKey = 'openNow' | 'open24h' | 'delivery'

/** One list pattern for every place type: chips on top, PlaceCards below. */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ type: string; openNow?: string }>()
  const type = isPlaceType(params.type) ? params.type : undefined
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  // "فاتح دلوقتي" is on by default; ?openNow=1 keeps it on explicitly.
  const [filters, setFilters] = useState<Record<ChipKey, boolean>>({
    openNow: params.openNow !== '0',
    open24h: false,
    delivery: false,
  })
  const toggle = (k: ChipKey) => setFilters((f) => ({ ...f, [k]: !f[k] }))

  const query = useBrowse({ type, ...filters }, { enabled: !!type })
  const { items, usedLocation } = useMemo(
    () => flattenBrowse(query.data),
    [query.data],
  )

  const title = type ? CATEGORY_META[type].label : 'الأماكن'
  const showDelivery =
    type === PlaceType.PHARMACY || type === PlaceType.RESTAURANT

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title }} />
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
        <EmptyState message="النوع ده مش موجود." icon="help-circle-outline" />
      ) : query.isPending ? (
        <LoadingState />
      ) : query.isError && items.length === 0 ? (
        <ErrorState onRetry={query.refetch} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <PlaceCard place={item} />}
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
              message="مفيش أماكن مطابقة — جرّب تشيل فلتر"
              icon="funnel-outline"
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
