import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  SectionList,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { AppText, Chip, IconButton, SearchField } from '@/components/ui'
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
import { groupSearchResults } from '@/lib/search'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Search by name, type, offering or district; results grouped by match kind. */
export default function SearchScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [openNow, setOpenNow] = useState(false)
  const [delivery, setDelivery] = useState(false)

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(id)
  }, [text])

  const area = useArea()
  const types = useMemo(() => visibleCategories(area.data?.types), [area.data])
  const query = useBrowse({ q, openNow, delivery }, { enabled: q.length > 0 })
  const items = useMemo(() => flattenBrowse(query.data).items, [query.data])
  const sections = useMemo(() => groupSearchResults(items), [items])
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
            placeholder="ابحث عن مكان أو حاجة…"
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

        {searching ? (
          <View style={styles.chips}>
            <Chip
              label="فاتح دلوقتي"
              selected={openNow}
              onPress={() => setOpenNow((v) => !v)}
            />
            <Chip
              label="بيوصّل"
              selected={delivery}
              onPress={() => setDelivery((v) => !v)}
            />
          </View>
        ) : null}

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
          <SectionList
            sections={sections}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            stickySectionHeadersEnabled={false}
            renderSectionHeader={({ section }) => (
              <AppText variant="headline" style={styles.sectionTitle}>
                {section.title}
              </AppText>
            )}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <PlaceCard place={item} />
                {item.match === 'offering' && item.offerings ? (
                  <AppText
                    variant="caption"
                    color="ink2"
                    numberOfLines={1}
                    style={styles.offerings}
                  >
                    بيقدّم: {item.offerings}
                  </AppText>
                ) : null}
              </View>
            )}
            onEndReachedThreshold={0.5}
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage)
                query.fetchNextPage()
            }}
            ListEmptyComponent={
              <View>
                <EmptyState
                  message={`مفيش نتايج لـ "${q}"`}
                  icon="search-outline"
                />
                {openNow || delivery ? (
                  <TouchableOpacity
                    style={styles.clear}
                    onPress={() => {
                      setOpenNow(false)
                      setDelivery(false)
                    }}
                    accessibilityRole="button"
                  >
                    <AppText variant="label" color="accent">
                      شيل الفلاتر
                    </AppText>
                  </TouchableOpacity>
                ) : null}
              </View>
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
    chips: {
      flexDirection: 'row',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingBottom: space.sm,
    },
    list: {
      paddingHorizontal: space.lg,
      paddingBottom: space.xxxl,
    },
    sectionTitle: { paddingTop: space.md, paddingBottom: space.sm },
    row: { marginBottom: space.md, gap: space.xs },
    offerings: { paddingHorizontal: space.sm },
    clear: { alignItems: 'center', paddingVertical: space.md },
  })
