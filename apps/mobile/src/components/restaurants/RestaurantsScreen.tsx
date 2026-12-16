import { useMemo } from 'react'
import { FlatList, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useRouter } from 'expo-router'
import type { Category } from '@hawaleak/types'
import { ArcRefresh, ArcRefreshIndicator, Chip, Skeleton, Text } from '@/components/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { placesCount } from '@/lib/plurals'
import { attributeFilterChips } from '@/lib/categories'
import { useWorldFilters, useWorldList } from '@/components/worlds/shared/useWorldFilters'
import { WorldTopBar } from '@/components/worlds/shared/WorldTopBar'
import { ListEmpty, PagingFooter } from '@/components/worlds/shared/ListParts'
import { GLASS, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { filterDefinition } from '@/components/worlds/shared/facts'
import { CuisineTiles } from './CuisineTiles'
import { EmberBackdrop, EmberScreen } from './EmberScreen'
import { FeaturedRestaurant } from './FeaturedRestaurant'
import { Glass } from '@/components/worlds/shared/Glass'
import { linear } from '@/theme/gradients'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { RestaurantCard } from './RestaurantCard'

/** Gap between grid cards, and the page margin. */
const GAP = space.md
const MARGIN = space.lg

export interface RestaurantsScreenProps {
  category: Category
  /** The route's `?openNow=` param: "0" starts with the filter off. */
  openNowParam?: string
}

/**
 * The restaurants list (Ember): header with the area, the "What are you
 * craving today?" headline, search, cuisine tiles and filter chips, one featured
 * open restaurant with a photo, then a 2-column grid. Same query, filters,
 * pagination, refresh and empty/error states as the generic category list.
 */
export function RestaurantsScreen(props: RestaurantsScreenProps) {
  // The theme is read below the provider; the backdrop photo comes from the query, so the list draws it itself.
  return (
    <EmberScreen backdrop={false}>
      <RestaurantsList {...props} />
    </EmberScreen>
  )
}

function RestaurantsList({ category, openNowParam }: RestaurantsScreenProps) {
  const insets = useSafeAreaInsets()
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useRestaurantsStrings()
  const { width, fontScale } = useWindowDimensions()
  // Big text or a narrow phone: one column, so names are not crushed.
  const columns = fontScale >= 1.3 || width < 340 ? 1 : 2
  const cellWidth = columns === 1 ? width - MARGIN * 2 : (width - MARGIN * 2 - GAP) / 2

  // "Open now" is on by default; ?openNow=1 keeps it on explicitly.
  const filters = useWorldFilters({ openNowParam })
  const { flags, attrs, toggleFlag, setAttr, toggleAttr, clear, anyFilter } = filters

  const cuisine = filterDefinition(category.attributes, 'cuisine')
  const cuisineKey = cuisine?.key ?? 'cuisine'
  // The cuisine field is the tiles; every other filterable field stays a chip.
  const attrChips = useMemo(
    () => attributeFilterChips(category.attributes.filter((d) => d.key !== 'cuisine')),
    [category],
  )

  const { query, items, usedLocation, total, refreshing, loadMore } = useWorldList(category, filters)

  // Featured: the first item, only when it is open now and has a cover photo.
  const first = items[0]
  const featured = first?.openStatus?.openNow === true && !!first.coverImage ? first : undefined
  const rest = featured ? items.slice(1) : items
  const backdrop = featured?.coverImage ?? items.find((p) => p.coverImage)?.coverImage

  const header = (
    <View style={styles.header}>
      <WorldTopBar />

      <View style={styles.pad}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={t.headerA11y}
        >
          <Text variant="display">{t.headlineLine1}</Text>
          <Text variant="display" color="brandText">
            {t.headlineLine2}
          </Text>
        </View>
        {!query.isPending && total > 0 ? (
          <Text variant="numeral" style={styles.count}>
            {placesCount(total)}
          </Text>
        ) : null}
      </View>

      <Glass
        radius={radius.pill}
        accessibilityRole="search"
        accessibilityLabel={t.searchPlaceholder}
        onPress={() => router.push('/search')}
        style={styles.search}
      >
        <Ionicons name="search" size={22} color={colors.ink2} />
        <Text variant="body" color="ink2" numberOfLines={1} style={styles.searchText}>
          {t.searchPlaceholder}
        </Text>
      </Glass>

      {cuisine ? (
        <CuisineTiles
          options={cuisine.options}
          value={attrs[cuisineKey] ?? null}
          onChange={(v) => setAttr(cuisineKey, v)}
        />
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chips}
      >
        <Chip label={t.openNow} selected={flags.openNow} onPress={() => toggleFlag('openNow')} />
        <Chip label={t.deliversChip} selected={flags.delivery} onPress={() => toggleFlag('delivery')} />
        {attrChips.map((chip) => (
          <Chip
            key={chip.id}
            label={chip.label}
            selected={attrs[chip.key] === chip.value}
            onPress={() => toggleAttr(chip)}
          />
        ))}
      </ScrollView>

      {!usedLocation && items.length > 0 ? (
        <View style={[styles.note, styles.pad]}>
          <Ionicons name="location-outline" size={14} color={colors.ink2} />
          <Text variant="caption" color="ink2">
            {t.locationSortNote}
          </Text>
        </View>
      ) : null}

      {featured ? (
        <View style={styles.pad}>
          <FeaturedRestaurant key={featured.id} place={featured} usedLocation={usedLocation} />
        </View>
      ) : null}

      {rest.length > 0 ? (
        <Text variant="sectionHeading" accessibilityRole="header" style={[styles.pad, styles.sectionTitle]}>
          {t.aroundYouHeading}
        </Text>
      ) : null}
    </View>
  )

  return (
    <>
      <EmberBackdrop photo={backdrop} />
      <Stack.Screen options={{ headerShown: false }} />
      {/* The list runs to the top of the screen; content is inset by the safe area. */}
      <View style={styles.flex}>
        <View style={styles.flex}>
          <FlatList
            key={columns}
            data={rest}
            keyExtractor={(p) => p.id}
            numColumns={columns}
            columnWrapperStyle={columns > 1 ? styles.row : undefined}
            contentContainerStyle={[styles.list, { paddingTop: insets.top }]}
            renderItem={({ item }) => (
              <View style={[styles.cell, { width: cellWidth }, columns === 1 && styles.rowSingle]}>
                <RestaurantCard place={item} single={columns === 1} />
              </View>
            )}
            refreshControl={
              <ArcRefresh
                refreshing={refreshing}
                onRefresh={query.refetch}
                progressViewOffset={insets.top}
              />
            }
            onEndReachedThreshold={0.5}
            onEndReached={loadMore}
            ListHeaderComponent={header}
            ListEmptyComponent={
              items.length > 0 ? null : query.isPending ? (
                <View testID="restaurants-skeleton" style={[styles.row, styles.skeletonGrid]}>
                  {[0, 1, 2, 3].map((i) => (
                    <CardSkeleton key={i} width={cellWidth} />
                  ))}
                </View>
              ) : (
                <ListEmpty
                  error={query.isError}
                  onRetry={query.refetch}
                  anyFilter={anyFilter}
                  onClear={clear}
                  onSearch={() => router.push('/search')}
                  title={t.emptyTitle}
                  helper={t.emptyHelper}
                  helperFiltered={t.emptyFilteredHelper}
                />
              )
            }
            ListFooterComponent={
              <PagingFooter
                fetching={query.isFetchingNextPage}
                failed={query.isError && items.length > 0}
                onRetry={query.fetchNextPage}
              />
            }
          />
          <ArcRefreshIndicator refreshing={refreshing} offset={insets.top + space.lg} />
        </View>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.statusFade, { height: insets.top + space.lg }]}
        />
      </View>
    </>
  )
}

/** A grid card placeholder: photo block, two lines. */
function CardSkeleton({ width }: { width: number }) {
  const styles = useThemedStyles(makeStyles)
  const t = useRestaurantsStrings()
  return (
    <Glass style={{ width }} accessibilityLabel={t.loadingA11y}>
      <Skeleton height={width} radius={0} tone="surface3" />
      <View style={styles.skeletonText}>
        <Skeleton width="80%" height={16} tone="surface3" />
        <Skeleton width="50%" height={12} tone="surface3" />
      </View>
    </Glass>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    statusFade: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.scrim[2], '0%'],
        [GLASS.scrim[2], '55%'],
        [GLASS.scrim[0], '100%'],
      ]),
    },
    header: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.md },
    pad: { paddingHorizontal: MARGIN },
    count: { marginTop: space.xs },
    search: {
      marginHorizontal: MARGIN,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 56,
      paddingHorizontal: space.xl,
    },
    searchText: { flex: 1 },
    chipsScroll: { flexGrow: 0 },
    chips: { flexDirection: 'row', gap: space.sm, paddingHorizontal: MARGIN },
    note: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    sectionTitle: { marginTop: space.sm },
    list: { paddingBottom: space.giant },
    row: { gap: GAP, paddingHorizontal: MARGIN, marginBottom: GAP },
    // One column: the row wrapper is the cell itself.
    rowSingle: { marginHorizontal: MARGIN, marginBottom: GAP },
    cell: {},
    skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap' },
    skeletonText: { padding: space.md, gap: space.sm },
  })
