import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { IconButton, SearchField } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { PlaceCard } from '@/components/places/PlaceCard'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/states/ListStates'
import { useArea } from '@/hooks/useArea'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Minimal search: name contains. (Search by need comes in a later sprint.) */
export default function SearchScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(id)
  }, [text])

  const area = useArea()
  const types = useMemo(() => visibleCategories(area.data?.types), [area.data])
  const query = useBrowse({ q }, { enabled: q.length > 0 })
  const items = useMemo(() => flattenBrowse(query.data).items, [query.data])
  const searching = text.trim().length > 0

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <View style={styles.bar}>
          <IconButton
            icon="chevron-forward"
            iconSize={24}
            accessibilityLabel="رجوع"
            onPress={() => router.back()}
          />
          <SearchField
            autoFocus
            value={text}
            onChangeText={setText}
            placeholder="محتاج إيه؟ دوا، أكل…"
            returnKeyType="search"
            autoCorrect={false}
            style={styles.field}
            trailing={
              text ? (
                <TouchableOpacity
                  onPress={() => setText('')}
                  hitSlop={10}
                  accessibilityLabel="مسح"
                >
                  <Ionicons name="close-circle" size={20} color={colors.ink3} />
                </TouchableOpacity>
              ) : null
            }
          />
        </View>

        {!searching ? (
          <View style={styles.shortcuts}>
            {types.length > 0 ? (
              <CategoryTiles
                types={types}
                onPress={(t) => router.push(`/category/${t}`)}
              />
            ) : null}
          </View>
        ) : query.isPending || q !== text.trim() ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState onRetry={query.refetch} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            renderItem={({ item }) => <PlaceCard place={item} />}
            onEndReachedThreshold={0.5}
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage)
                query.fetchNextPage()
            }}
            ListEmptyComponent={
              <EmptyState message="مفيش نتايج للبحث ده" icon="search-outline" />
            }
            ListFooterComponent={
              query.isFetchingNextPage ? (
                <ActivityIndicator color={colors.accent} />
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
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    field: { flex: 1 },
    shortcuts: { paddingHorizontal: space.lg, paddingTop: space.sm },
    list: {
      paddingHorizontal: space.lg,
      paddingBottom: space.xxxl,
      gap: space.md,
    },
  })
