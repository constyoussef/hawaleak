import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { Glass, GlassGroup, WashBackground } from '@/components/glass'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { PlaceCard } from '@/components/places/PlaceCard'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
import { useArea } from '@/hooks/useArea'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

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
    <WashBackground>
      <ScreenSafeArea>
        <GlassGroup style={styles.bar}>
          <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="رجوع">
            <Glass level="thin" interactive radius={24} style={styles.back}>
              <Ionicons name="chevron-forward" size={24} color={colors.ink} />
            </Glass>
          </TouchableOpacity>
          <Glass level="thin" radius={24} style={styles.field}>
            <Ionicons name="search" size={20} color={colors.ink2} />
            <TextInput
              autoFocus
              value={text}
              onChangeText={setText}
              placeholder="محتاج إيه؟ دوا، أكل…"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              returnKeyType="search"
              autoCorrect={false}
            />
            {text ? (
              <TouchableOpacity onPress={() => setText('')} hitSlop={10} accessibilityLabel="مسح">
                <Ionicons name="close-circle" size={20} color={colors.ink3} />
              </TouchableOpacity>
            ) : null}
          </Glass>
        </GlassGroup>

        {!searching ? (
          <View style={styles.shortcuts}>
            {types.length > 0 ? <CategoryTiles types={types} onPress={(t) => router.push(`/category/${t}`)} /> : null}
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
              if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage()
            }}
            ListEmptyComponent={<EmptyState message="مفيش نتايج للبحث ده" icon="search-outline" />}
            ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null}
          />
        )}
      </ScreenSafeArea>
    </WashBackground>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
    back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 48 },
    input: { flex: 1, color: t.colors.ink, fontSize: 16, paddingVertical: 8 },
    shortcuts: { paddingHorizontal: 16, paddingTop: 8 },
    list: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
  })
