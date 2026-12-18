import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import type { PublicDoctor, PublicPlace } from '@hawaleak/types'
import {
  AppText,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  SearchField,
  SectionHeader,
  Skeleton,
} from '@/components/ui'
import { AiAskCard } from '@/components/ai/AiAskCard'
import { useAiEntry } from '@/hooks/useAiAccess'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { CategoryShortcuts } from '@/components/search/CategoryShortcuts'
import { RecentSearches } from '@/components/search/RecentSearches'
import { OpenNowRow } from '@/components/home/OpenNowRow'
import { GroupedItem } from '@/components/places/GroupedItem'
import { DoctorCard } from '@/components/doctors/DoctorCard'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { useArea } from '@/hooks/useArea'
import { normalizeQuery, SEARCH_SETTLE_MS, useSearchTracking } from '@/hooks/useSearchTracking'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { useCategories } from '@/hooks/useCategories'
import { useSearchStrings } from '@/i18n/search'
import { useRecentSearchStore } from '@/store/useRecentSearchStore'
import {
  groupSearchResults,
  withDoctorsSection,
  type AnySearchSection,
} from '@/lib/search'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Search by name, type, offering or district; results grouped by match kind. */
export default function SearchScreen() {
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const s = useSearchStrings()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  // Home hands over a past search (`q`) or a quick filter (`openNow`, `delivery`, `open24h` = 1).
  const params = useLocalSearchParams<{ q?: string; openNow?: string; delivery?: string; open24h?: string }>()
  const [text, setText] = useState(params.q ?? '')
  const [q, setQ] = useState((params.q ?? '').trim())
  const [openNow, setOpenNow] = useState(params.openNow === '1')
  const [delivery, setDelivery] = useState(params.delivery === '1')
  const [open24h, setOpen24h] = useState(params.open24h === '1')
  const filtered = openNow || delivery || open24h

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(id)
  }, [text])

  const area = useArea()
  const allCategories = useCategories()
  // Every active category, not only those with places here (each world says honestly when it has none).
  const categories = allCategories
  const query = useBrowse({ q, openNow, delivery, open24h }, { enabled: q.length > 0 || filtered })
  const items = useMemo(() => flattenBrowse(query.data).items, [query.data])
  const doctorsQuery = useDoctors({ q, pageSize: 6 }, { enabled: q.length > 0 })
  // A disabled query stays `isPending` forever in TanStack v5: only wait on doctors when they are asked for.
  const doctorsLoading = q.length > 0 && doctorsQuery.isPending
  // Doctors lead, then places, then places that offer it (the prototype order).
  const sections = useMemo(() => {
    const d = flattenDoctors(doctorsQuery.data)
    const all = withDoctorsSection(groupSearchResults(items), d.items, d.total)
    return [
      ...all.filter((x) => x.key === 'doctors'),
      ...all.filter((x) => x.key !== 'doctors'),
    ]
  }, [items, doctorsQuery.data])
  const searching = text.trim().length > 0 || filtered
  const resultTotal = sections.reduce((n, s) => n + s.data.length, 0)
  // A thin result list offers to ask the assistant instead (when the API has it on).
  const aiEntry = useAiEntry()
  const askAi = aiEntry.visible && resultTotal <= 2
  const browse = (
    <CategoryShortcuts
      categories={categories}
      onPress={(c) => router.push(`/category/${c.slug}`)}
    />
  )
  const aiCard = (
    <AiAskCard
      variant="search"
      query={q}
      onPress={() => aiEntry.open(text.trim())}
    />
  )
  const settled =
    q.length > 0 &&
    q === text.trim() &&
    !query.isPending &&
    !doctorsLoading &&
    !query.isError
  // Remember a search on this device once it has settled (results or none),
  // the same moment the usage tracker counts it.
  const addRecent = useRecentSearchStore((st) => st.add)
  useEffect(() => {
    if (!settled || !normalizeQuery(q)) return
    const id = setTimeout(() => addRecent(q), SEARCH_SETTLE_MS)
    return () => clearTimeout(id)
  }, [settled, q, addRecent])
  useSearchTracking({
    query: q,
    settled,
    resultCount: sections.reduce((n, s) => n + s.data.length, 0),
    areaId: area.data?.id,
  })

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <View style={styles.bar}>
          <IconButton
            icon={isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel={s.back}
            onPress={() => router.back()}
          />
          <SearchField
            autoFocus={!filtered && !params.q}
            value={text}
            onChangeText={setText}
            placeholder={s.placeholder}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.field}
          />
        </View>

        {searching ? (
          <View style={styles.chips}>
            <Chip
              label={s.chips.openNow}
              selected={openNow}
              onPress={() => setOpenNow((v) => !v)}
            />
            <Chip
              label={s.chips.delivery}
              selected={delivery}
              onPress={() => setDelivery((v) => !v)}
            />
            <Chip
              label={s.chips.open24h}
              selected={open24h}
              onPress={() => setOpen24h((v) => !v)}
            />
          </View>
        ) : null}

        {!searching ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.idle}
          >
            <RecentSearches onPick={setText} />
            {aiEntry.visible ? (
              <AiAskCard variant="home" onPress={() => aiEntry.open()} />
            ) : null}
            <View style={styles.shortcuts}>
              <AppText variant="label" color="ink2" accessibilityRole="header">
                {s.shortcutsTitle}
              </AppText>
              {browse}
            </View>
          </ScrollView>
        ) : query.isPending || doctorsLoading || q !== text.trim() ? (
          <View testID="search-skeleton">
            <View style={styles.cards}>
              <Skeleton height={142} radius={18} />
              <Skeleton height={142} radius={18} />
              <Skeleton height={142} radius={18} />
            </View>
          </View>
        ) : query.isError ? (
          <View style={styles.pad}>
            <ErrorState onRetry={query.refetch} />
          </View>
        ) : (
          <SectionList<PublicPlace | PublicDoctor, AnySearchSection>
            sections={sections}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            stickySectionHeadersEnabled={false}
            renderSectionHeader={({ section }) => (
              <View style={styles.sectionHeader}>
                <SectionHeader
                  title={section.title}
                  action={
                    section.key === 'doctors' && section.more
                      ? {
                          label: s.allResults,
                          onPress: () =>
                            router.push({
                              pathname: '/doctors/list',
                              params: { q, today: '0' },
                            }),
                        }
                      : undefined
                  }
                />
              </View>
            )}
            renderItem={({ item, index, section }) =>
              section.key === 'doctors' ? (
                <GroupedItem index={index} count={section.data.length}>
                  <DoctorCard doctor={item as PublicDoctor} />
                </GroupedItem>
              ) : (
                <View style={styles.card}>
                  <OpenNowRow place={item as PublicPlace} />
                  {(item as PublicPlace).match === 'offering' &&
                  (item as PublicPlace).offerings ? (
                    <AppText
                      variant="caption"
                      color="ink2"
                      numberOfLines={1}
                      style={styles.offerings}
                    >
                      {s.offersPrefix({ offerings: (item as PublicPlace).offerings ?? '' })}
                    </AppText>
                  ) : null}
                </View>
              )
            }
            onEndReachedThreshold={0.5}
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage)
                query.fetchNextPage()
            }}
            ListEmptyComponent={
              <View style={styles.pad}>
                <EmptyState
                  title={q ? s.emptyTitle({ query: q }) : s.emptyFilteredTitle}
                  helper={
                    filtered
                      ? s.emptyFilteredHelper
                      : s.emptyDefaultHelper
                  }
                  icon="search-outline"
                  action={
                    filtered
                      ? {
                          label: s.clearFilters,
                          onPress: () => {
                            setOpenNow(false)
                            setDelivery(false)
                            setOpen24h(false)
                          },
                        }
                      : { label: s.clearSearch, onPress: () => setText('') }
                  }
                />
                {askAi ? aiCard : null}
                <View style={styles.browse}>
                  <AppText variant="heading" accessibilityRole="header">
                    {s.browseInstead}
                  </AppText>
                  {browse}
                </View>
              </View>
            }
            ListFooterComponent={
              query.isFetchingNextPage ? (
                <ActivityIndicator
                  color={colors.brandText}
                  style={styles.footer}
                />
              ) : askAi && resultTotal > 0 ? (
                <View style={styles.pad}>{aiCard}</View>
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
    field: {
      flex: 1,
      minHeight: 56,
      borderRadius: radius.pill,
      shadowOpacity: 0,
      elevation: 0,
    },
    pad: { paddingHorizontal: space.lg },
    cards: { gap: space.md, paddingHorizontal: space.lg },
    card: { paddingHorizontal: space.lg, paddingTop: space.md },
    idle: {
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.xxxl,
      gap: space.xl,
    },
    shortcuts: { gap: space.sm },
    browse: { gap: space.md, paddingTop: space.xl },
    chips: {
      flexDirection: 'row',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingBottom: space.sm,
    },
    list: {
      paddingBottom: space.xxxl,
    },
    sectionHeader: {
      paddingHorizontal: space.lg,
      paddingTop: space.xl,
      paddingBottom: space.xs,
    },
    footer: { paddingVertical: space.lg },
    offerings: {
      paddingHorizontal: space.lg,
      paddingBottom: space.md,
    },
  })
