import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { Glass, GlassGroup, WashBackground } from '@/components/glass'
import { PlaceCard } from '@/components/places/PlaceCard'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { CATEGORY_META, isPlaceType } from '@/lib/categories'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

type ChipKey = 'openNow' | 'open24h' | 'delivery'

function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Glass level="thin" interactive radius={22} style={[styles.chip, on && styles.chipOn]}>
        {on ? <Ionicons name="checkmark" size={16} color={colors.accent} /> : null}
        <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
      </Glass>
    </TouchableOpacity>
  )
}

/** One list pattern for every place type: chips on top, PlaceCards below. */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ type: string; openNow?: string }>()
  const type = isPlaceType(params.type) ? params.type : undefined
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  // "فاتح دلوقتي" is on by default; ?openNow=1 keeps it on explicitly.
  const [filters, setFilters] = useState<Record<ChipKey, boolean>>({ openNow: params.openNow !== '0', open24h: false, delivery: false })
  const toggle = (k: ChipKey) => setFilters((f) => ({ ...f, [k]: !f[k] }))

  const query = useBrowse({ type, ...filters }, { enabled: !!type })
  const { items, usedLocation } = useMemo(() => flattenBrowse(query.data), [query.data])

  const title = type ? CATEGORY_META[type].label : 'الأماكن'
  const showDelivery = type === PlaceType.PHARMACY || type === PlaceType.RESTAURANT

  return (
    <WashBackground>
      <Stack.Screen options={{ title }} />
      <GlassGroup style={styles.chips}>
        <FilterChip label="فاتح دلوقتي" on={filters.openNow} onPress={() => toggle('openNow')} />
        {type === PlaceType.PHARMACY ? (
          <FilterChip label="24 ساعة" on={filters.open24h} onPress={() => toggle('open24h')} />
        ) : null}
        {showDelivery ? <FilterChip label="بيوصّل" on={filters.delivery} onPress={() => toggle('delivery')} /> : null}
      </GlassGroup>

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
            if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage()
          }}
          ListHeaderComponent={
            !usedLocation && items.length > 0 ? (
              <View style={styles.note}>
                <Ionicons name="location-outline" size={14} color={colors.ink2} />
                <Text style={styles.noteText}>فعّل الموقع علشان نرتّب بالأقرب</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={<EmptyState message="مفيش أماكن مطابقة — جرّب تشيل فلتر" icon="funnel-outline" />}
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <ActivityIndicator color={colors.accent} style={styles.footer} />
            ) : query.isError ? (
              <ErrorState onRetry={query.fetchNextPage} />
            ) : null
          }
        />
      )}
    </WashBackground>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, minHeight: 44 },
    chipOn: { borderWidth: 1, borderColor: t.colors.accent },
    chipText: { color: t.colors.ink2, fontSize: 14, fontWeight: '700' },
    chipTextOn: { color: t.colors.accent },
    list: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
    note: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 4 },
    noteText: { color: t.colors.ink2, fontSize: 12 },
    footer: { paddingVertical: 16 },
  })
