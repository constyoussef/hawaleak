import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  I18nManager,
  SectionList,
  StyleSheet,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import type { PublicDoctor, PublicPlace } from '@hawaleak/types'
import {
  AppText,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  ListSection,
  SearchField,
  SectionHeader,
  SkeletonRow,
} from '@/components/ui'
import { AiAskCard } from '@/components/ai/AiAskCard'
import { useAiEntry } from '@/hooks/useAiAccess'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { CategoryShortcuts } from '@/components/search/CategoryShortcuts'
import { OpenNowRow } from '@/components/home/OpenNowRow'
import { GroupedItem } from '@/components/places/GroupedItem'
import { DoctorCard } from '@/components/doctors/DoctorCard'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { useArea } from '@/hooks/useArea'
import { useSearchTracking } from '@/hooks/useSearchTracking'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { useCategories } from '@/hooks/useCategories'
import {
  groupSearchResults,
  withDoctorsSection,
  type AnySearchSection,
} from '@/lib/search'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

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
  const allCategories = useCategories()
  // Every active category, not only those with places here (each world says honestly when it has none).
  const categories = allCategories
  const query = useBrowse({ q, openNow, delivery }, { enabled: q.length > 0 })
  const items = useMemo(() => flattenBrowse(query.data).items, [query.data])
  const doctorsQuery = useDoctors({ q, pageSize: 6 }, { enabled: q.length > 0 })
  // Doctors lead, then places, then places that offer it (the prototype order).
  const sections = useMemo(() => {
    const d = flattenDoctors(doctorsQuery.data)
    const all = withDoctorsSection(groupSearchResults(items), d.items, d.total)
    return [
      ...all.filter((x) => x.key === 'doctors'),
      ...all.filter((x) => x.key !== 'doctors'),
    ]
  }, [items, doctorsQuery.data])
  const searching = text.trim().length > 0
  const resultTotal = sections.reduce((n, s) => n + s.data.length, 0)
  // A thin result list offers to ask the assistant instead (when the API has it on).
  const aiEntry = useAiEntry()
  const askAi = aiEntry.visible && resultTotal <= 2
  const aiCard = (
    <AiAskCard
      variant="search"
      query={q}
      onPress={() => aiEntry.open(text.trim())}
    />
  )
  useSearchTracking({
    query: q,
    settled:
      q.length > 0 &&
      q === text.trim() &&
      !query.isPending &&
      !doctorsQuery.isPending &&
      !query.isError,
    resultCount: sections.reduce((n, s) => n + s.data.length, 0),
    areaId: area.data?.id,
  })

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <View style={styles.bar}>
          <IconButton
            icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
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
            <AppText variant="heading" accessibilityRole="header">
              تدوّر على إيه؟
            </AppText>
            <AppText variant="body" color="ink2">
              اكتب اسم مكان أو حاجة محتاجها، أو افتح نوع من الأنواع دي.
            </AppText>
            <CategoryShortcuts
              categories={categories}
              onPress={(c) => router.push(`/category/${c.slug}`)}
            />
          </View>
        ) : query.isPending || doctorsQuery.isPending || q !== text.trim() ? (
          <View testID="search-skeleton">
            <ListSection>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </ListSection>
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
                          label: 'كل النتايج',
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
                <GroupedItem index={index} count={section.data.length}>
                  <OpenNowRow place={item as PublicPlace} />
                  {(item as PublicPlace).match === 'offering' &&
                  (item as PublicPlace).offerings ? (
                    <AppText
                      variant="caption"
                      color="ink2"
                      numberOfLines={1}
                      style={styles.offerings}
                    >
                      بيقدّم: {(item as PublicPlace).offerings}
                    </AppText>
                  ) : null}
                </GroupedItem>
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
                  title={`مفيش نتايج لـ "${q}"`}
                  helper={
                    openNow || delivery
                      ? 'جرّب تشيل الفلاتر أو تكتب كلمة تانية.'
                      : 'جرّب كلمة تانية أو اسم النوع، زي صيدلية أو دكتور.'
                  }
                  icon="search-outline"
                  action={
                    openNow || delivery
                      ? {
                          label: 'شيل الفلاتر',
                          onPress: () => {
                            setOpenNow(false)
                            setDelivery(false)
                          },
                        }
                      : { label: 'امسح البحث', onPress: () => setText('') }
                  }
                />
                {askAi ? aiCard : null}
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
    shortcuts: {
      paddingHorizontal: space.lg,
      paddingTop: space.lg,
      gap: space.md,
    },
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
