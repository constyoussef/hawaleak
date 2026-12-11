import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  I18nManager,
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
  ArcRefresh,
  ArcRefreshIndicator,
  IconButton,
  ListSection,
  Numeral,
  SkeletonRow,
} from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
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

  const refreshing = query.isRefetching && !query.isFetchingNextPage

  const clearFilters = () => {
    setFilters({ openNow: false, open24h: false, delivery: false })
    setAttrs({})
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <View style={styles.header}>
          <IconButton
            icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel="رجوع"
            onPress={() => router.back()}
          />
          <View style={styles.titleRow}>
            <AppText
              variant="display"
              accessibilityRole="header"
              style={styles.title}
            >
              {title}
            </AppText>
            {category && !query.isPending && total > 0 ? (
              <Numeral
                size="lg"
                value={String(total)}
                unit="مكان"
                accessibilityLabel={`${total} مكان`}
                style={styles.count}
              />
            ) : null}
          </View>
        </View>
        <ScrollView
          horizontal
          style={styles.chipsScroll}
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
          <View testID="category-skeleton">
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
          <View style={styles.flex}>
            <FlatList
              data={items}
              keyExtractor={(p) => p.id}
              contentContainerStyle={styles.list}
              renderItem={({ item, index }) => (
                <GroupedItem index={index} count={items.length}>
                  <PlaceCard place={item} />
                </GroupedItem>
              )}
              refreshControl={
                <ArcRefresh refreshing={refreshing} onRefresh={query.refetch} />
              }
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
                <View style={styles.pad}>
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
                        : {
                            label: 'ابحث',
                            onPress: () => router.push('/search'),
                          }
                    }
                  />
                </View>
              }
              ListFooterComponent={
                query.isFetchingNextPage ? (
                  <ActivityIndicator
                    color={colors.brandText}
                    style={styles.footer}
                  />
                ) : query.isError ? (
                  <ErrorState onRetry={query.fetchNextPage} />
                ) : null
              }
            />
            <ArcRefreshIndicator refreshing={refreshing} />
          </View>
        )}
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    flex: { flex: 1 },
    header: {
      paddingHorizontal: space.lg,
      paddingTop: space.sm,
      paddingBottom: space.md,
      gap: space.xs,
      alignItems: 'flex-start',
    },
    titleRow: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: space.md,
    },
    title: { flexShrink: 1 },
    count: { paddingBottom: space.sm },
    chipsScroll: { flexGrow: 0 },
    chips: {
      flexDirection: 'row',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingBottom: space.md,
    },
    pad: { paddingHorizontal: space.lg },
    list: {
      paddingBottom: space.xxxl,
    },
    note: {
      paddingHorizontal: space.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      paddingBottom: space.sm,
    },
    footer: { paddingVertical: space.lg },
  })
