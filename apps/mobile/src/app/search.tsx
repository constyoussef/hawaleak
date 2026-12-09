import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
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
  SkeletonRow,
} from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { GroupedItem } from '@/components/places/GroupedItem'
import { PlaceCard } from '@/components/places/PlaceCard'
import { DoctorCard } from '@/components/doctors/DoctorCard'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { useArea } from '@/hooks/useArea'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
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
  const categories = useMemo(() => visibleCategories(allCategories, area.data), [allCategories, area.data])
  const query = useBrowse({ q, openNow, delivery }, { enabled: q.length > 0 })
  const items = useMemo(() => flattenBrowse(query.data).items, [query.data])
  const doctorsQuery = useDoctors(
    { q, pageSize: 6 },
    { enabled: q.length > 0 },
  )
  const sections = useMemo(() => {
    const d = flattenDoctors(doctorsQuery.data)
    return withDoctorsSection(groupSearchResults(items), d.items, d.total)
  }, [items, doctorsQuery.data])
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
                <Pressable
                  onPress={() => setText('')}
                  style={styles.clearBtn}
                  accessibilityRole="button"
                  accessibilityLabel="مسح"
                >
                  <Ionicons name="close-circle" size={20} color={colors.ink3} />
                </Pressable>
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
            {categories.length > 0 ? (
              <CategoryTiles
                categories={categories}
                onPress={(c) => router.push(`/category/${c.slug}`)}
              />
            ) : null}
          </View>
        ) : query.isPending || doctorsQuery.isPending || q !== text.trim() ? (
          <View testID="search-skeleton" style={styles.pad}>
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
              <AppText variant="title2" accessibilityRole="header" style={styles.sectionTitle}>
                {section.title}
              </AppText>
            )}
            renderSectionFooter={({ section }) =>
              section.key === 'doctors' && section.more ? (
                <Pressable
                  style={styles.clear}
                  onPress={() =>
                    router.push({
                      pathname: '/doctors/list',
                      params: { q, today: '0' },
                    })
                  }
                  accessibilityRole="link"
                >
                  <AppText variant="label" color="brandText">
                    كل النتايج
                  </AppText>
                </Pressable>
              ) : null
            }
            renderItem={({ item, index, section }) =>
              section.key === 'doctors' ? (
                <GroupedItem index={index} count={section.data.length}>
                  <DoctorCard doctor={item as PublicDoctor} />
                </GroupedItem>
              ) : (
                <GroupedItem index={index} count={section.data.length}>
                  <PlaceCard place={item as PublicPlace} />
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
    field: {
      flex: 1,
      minHeight: 52,
      borderRadius: radius.md,
      shadowOpacity: 0,
      elevation: 0,
    },
    clearBtn: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pad: { paddingHorizontal: space.lg },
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
    sectionTitle: { paddingTop: space.lg, paddingBottom: space.sm },
    offerings: {
      paddingHorizontal: space.lg,
      paddingBottom: space.md,
    },
    clear: { alignItems: 'center', paddingVertical: space.md },
  })
