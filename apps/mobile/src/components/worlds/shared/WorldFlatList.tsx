import type { ReactElement, ReactNode } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { useArea } from '@/hooks/useArea'
import type { Category } from '@hawaleak/types'
import { ArcRefresh, ArcRefreshIndicator, Skeleton, SkeletonRow } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { CollectingEmpty } from './Collecting'
import { ListEmpty, PagingFooter } from './ListParts'
import type { Tint } from './tint'

/** What the list needs from a paged query (browse or doctors). */
export interface PagedList {
  query: {
    isPending: boolean
    isError: boolean
    isFetchingNextPage: boolean
    refetch: () => unknown
    fetchNextPage: () => unknown
  }
  items: unknown[]
  refreshing: boolean
  loadMore: () => void
}

/**
 * The scaffolding a world's list shares: the canvas, a header the world
 * draws, rows the world draws, then paging, pull to refresh, a skeleton shaped
 * like the rows, the honest "collecting" page, and the empty and error states.
 */
export function WorldFlatList<T extends { id: string }>({
  category,
  tint,
  list,
  data,
  header,
  renderItem,
  collecting,
  anyFilter,
  onClear,
  skeleton = 'rows',
  empty,
  hideEmpty = false,
}: {
  category: Category
  tint: Tint
  list: PagedList
  data: T[]
  header: ReactElement
  renderItem: (item: T, index: number) => ReactNode
  /** Keeps the list mounted across a header-driven switch of `data` (the clinics tabs). */
  listKey?: string
  collecting: boolean
  anyFilter: boolean
  onClear: () => void
  skeleton?: 'rows' | 'cards'
  empty: { title: string; helper: string; helperFiltered: string }
  /** The header already shows the content (the pharmacy answer): no empty state under it. */
  hideEmpty?: boolean
}) {
  const area = useArea()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { query, items, refreshing, loadMore } = list
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <FlatList
          data={collecting ? [] : data}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          renderItem={({ item, index }) => <>{renderItem(item, index)}</>}
          refreshControl={
            <ArcRefresh
              refreshing={refreshing}
              // The area counts are cached too: refresh them with the places.
              onRefresh={() => {
                void area.refetch()
                void query.refetch()
              }}
            />
          }
          onEndReachedThreshold={0.5}
          onEndReached={loadMore}
          ListEmptyComponent={
            collecting ? (
              <CollectingEmpty category={category} tint={tint} />
            ) : query.isPending ? (
              <View testID="world-skeleton">
                {skeleton === 'cards' ? (
                  <View style={styles.cards}>
                    {[0, 1].map((i) => (
                      <Skeleton key={i} height={260} radius={radius.xl} />
                    ))}
                  </View>
                ) : (
                  [0, 1, 2, 3].map((i) => <SkeletonRow key={i} avatar={false} />)
                )}
              </View>
            ) : hideEmpty ? null : (
              <ListEmpty
                error={query.isError}
                onRetry={query.refetch}
                anyFilter={anyFilter}
                onClear={onClear}
                onSearch={() => router.push('/search')}
                title={empty.title}
                helper={empty.helper}
                helperFiltered={empty.helperFiltered}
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
        <ArcRefreshIndicator refreshing={refreshing} />
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    list: { paddingBottom: space.giant },
    cards: { gap: space.lg, paddingHorizontal: space.lg },
  })
