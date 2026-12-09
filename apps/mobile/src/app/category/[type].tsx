import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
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
import { PlaceCard } from '@/components/places/PlaceCard'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import {
  attributeFilterChips,
  findCategory,
  type AttrChip,
} from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

type ChipKey = 'openNow' | 'open24h' | 'delivery'

/**
 * One list pattern for every category: title and chips on top, place rows
 * below. The route param is a category slug, or an old `PHARMACY`-style type
 * from links made before M1.2.
 */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ type: string; openNow?: string }>()
  const category = findCategory(useCategories(), params.type)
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
  // Field filters: one value per field (picking another option replaces it).
  const [attrs, setAttrs] = useState<Record<string, string>>({})
  const toggleAttr = (chip: AttrChip) =>
    setAttrs(({ [chip.key]: current, ...rest }) =>
      current === chip.value ? rest : { ...rest, [chip.key]: chip.value },
    )
  const attrChips = useMemo(
    () => attributeFilterChips(category?.attributes ?? []),
    [category],
  )
  const anyFilter =
    filters.openNow ||
    filters.open24h ||
    filters.delivery ||
    Object.keys(attrs).length > 0

  const query = useBrowse(
    { category: category?.slug, attrs, ...filters },
    { enabled: !!category },
  )
  const { items, usedLocation, total } = useMemo(
    () => flattenBrowse(query.data),
    [query.data],
  )

  const title = category ? category.pluralAr : 'الأماكن'
  // 24 h and delivery are shared columns; they only mean something here.
  const show24h = category?.slug === 'pharmacy'
  const showDelivery =
    category?.slug === 'pharmacy' || category?.slug === 'restaurant'

  const clearFilters = () => {
    setFilters({ openNow: false, open24h: false, delivery: false })
    setAttrs({})
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <ScreenTitle
          title={title}
          subtitle={
            category && !query.isPending && total > 0
              ? `${total} مكان`
              : undefined
          }
          onBack={() => router.back()}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <Chip
            label="فاتح دلوقتي"
            selected={filters.openNow}
            onPress={() => toggle('openNow')}
          />
          {show24h ? (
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
          {attrChips.map((chip) => (
            <Chip
              key={chip.id}
              label={chip.label}
              selected={attrs[chip.key] === chip.value}
              onPress={() => toggleAttr(chip)}
            />
          ))}
        </ScrollView>

        {!category ? (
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
                <ActivityIndicator
                  color={colors.accent}
                  style={styles.footer}
                />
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
