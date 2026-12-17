import { useEffect, useMemo, useState } from 'react'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import {
  AppText,
  ArcRefresh,
  ArcRefreshIndicator,
  EmptyState,
  ErrorState,
  ListSection,
  SectionHeader,
  Skeleton,
  SkeletonRow,
  Wordmark,
} from '@/components/ui'
import { AiAskCard } from '@/components/ai/AiAskCard'
import { useAiEntry } from '@/hooks/useAiAccess'
import { buildGridItems, CategoryGrid } from '@/components/home/CategoryGrid'
import { pickLead } from '@/components/home/layout'
import { HomeSearch } from '@/components/home/HomeSearch'
import { OpenNowRow } from '@/components/home/OpenNowRow'
import { Slogan } from '@/components/home/Slogan'
import { NightPharmacyCard } from '@/components/places/NightPharmacyCard'
import { DoctorsTodayCard } from '@/components/doctors/DoctorsTodayCard'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { NoAreaPanel } from '@/components/areas/NoAreaPanel'
import { useArea, useAreaStartup } from '@/hooks/useArea'
import { useUserLocation } from '@/hooks/useUserLocation'
import { useAreaStore } from '@/store/useAreaStore'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { useCategories } from '@/hooks/useCategories'
import { isDoctorsCardHours } from '@/lib/doctors'
import { placeCategory } from '@/lib/categories'
import {
  radius,
  space,
  useMotion,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

/** First open places shown on home; "الكل" opens the full list. */
const OPEN_NOW_LIMIT = 5

/** Screen margin: 20 on 360dp and wider, 16 below. */
const WIDE_SCREEN = 360

/** Home: where am I, what do I need, what is open now. */
export default function HomeScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const aiEntry = useAiEntry()
  const tabInset = useTabBarInset()
  const { width } = useWindowDimensions()
  const margin = width >= WIDE_SCREEN ? space.xl : space.lg
  const { reduced, timing } = useMotion()
  // Content rise on first load: a small translateY only. Never opacity, so the
  // page stays visible even if this animation never runs. Still under Reduce Motion.
  const reveal = useSharedValue(reduced ? 1 : 0)
  useEffect(() => {
    reveal.value = withTiming(1, timing('gentle'))
  }, [])
  const revealStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - reveal.value) * 8 }],
  }))
  // Which area to browse: GPS on launch, else the saved choice (M1.3).
  useAreaStartup()
  const area = useArea()
  const { location } = useUserLocation()
  const openNow = useBrowse({ openNow: true }, { enabled: !!area.data })
  const [refreshing, setRefreshing] = useState(false)
  const [showAll, setShowAll] = useState(false)

  // Every active category, not only those with places here: an empty one stays and says it is coming.
  const categories = useCategories()
  const open = useMemo(() => flattenBrowse(openNow.data).items, [openNow.data])
  const doctorsQuery = useDoctors({ pageSize: 1 }, { enabled: !!area.data })
  // Unknown (not 0) until the request answers, so a loading tile is not shown as "coming".
  const doctorsTotal = doctorsQuery.data
    ? flattenDoctors(doctorsQuery.data).total
    : undefined

  // The time-relevant tile leads: doctors by day, pharmacies at night (same
  // Cairo-hour rule as the context card), only when that tile exists.
  const daytime = isDoctorsCardHours()
  const supportsDoctors = categories.some((c) => c.supportsDoctors)
  const counts = useMemo(
    () =>
      Object.fromEntries(
        (area.data?.categories ?? []).map((c) => [c.slug, c.count]),
      ),
    [area.data],
  )
  const gridItems = useMemo(
    () =>
      buildGridItems({
        categories,
        counts,
        doctorsTotal,
        onCategory: (c) => router.push(`/category/${c.slug}`),
        onDoctors: supportsDoctors ? () => router.push('/doctors') : undefined,
      }),
    [categories, counts, doctorsTotal, supportsDoctors, router],
  )
  // Open places per category among the loaded open-now rows: the fallback lead.
  const openCounts = useMemo(() => {
    const out: Record<string, number> = {}
    for (const p of open) {
      const slug = placeCategory(p).slug
      out[slug] = (out[slug] ?? 0) + 1
    }
    return out
  }, [open])
  const lead = pickLead(gridItems, { daytime, openCounts })

  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        area.refetch(),
        openNow.refetch(),
        doctorsQuery.refetch(),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <View style={styles.screen}>
      {/* ScreenSafeArea already pads the top inset; the ScrollView must not add it again. */}
      <ScreenSafeArea>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal: margin, paddingBottom: tabInset },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <ArcRefresh refreshing={refreshing} onRefresh={refresh} />
          }
        >
          <View style={styles.top}>
            <Wordmark />
            {area.data ? (
              <Pressable
                style={styles.location}
                onPress={() => router.push('/areas')}
                accessibilityRole="button"
                accessibilityLabel={`المنطقة: ${area.data.nameAr}`}
                accessibilityHint="غيّر المنطقة"
                hitSlop={8}
              >
                {/* The prototype's peach dot marks a GPS-chosen area; the store
                    does not record how the area was chosen, so it is omitted. */}
                <AppText variant="label" color="ink2" dense numberOfLines={1}>
                  {area.data.nameAr}
                </AppText>
                <Ionicons name="chevron-down" size={16} color={colors.ink2} />
              </Pressable>
            ) : null}
          </View>

          <Animated.View testID="home-body" style={[styles.body, revealStyle]}>
            {!area.isPending && !area.isError && !area.data ? (
              <NoAreaPanel
                start={area.start}
                areas={area.areas}
                location={location}
                onSelect={(slug) => useAreaStore.getState().choose(slug)}
              />
            ) : (
              <>
                <Slogan />

                <HomeSearch
                  placeholder="دوا، أكل، دكتور، حلاق…"
                  onPress={() => router.push('/search')}
                />
                {aiEntry.visible ? (
                  <AiAskCard
                    variant="home"
                    onPress={() => aiEntry.open()}
                  />
                ) : null}

                {area.isPending ? (
                  <View
                    testID="home-tiles-skeleton"
                    style={styles.tilesSkeleton}
                  >
                    <Skeleton width="100%" height={150} radius={radius.xl} />
                    <Skeleton width="48%" height={176} radius={radius.xl} />
                    <Skeleton width="48%" height={128} radius={radius.xl} />
                  </View>
                ) : area.isError ? (
                  <ErrorState onRetry={area.refetch} />
                ) : categories.length === 0 ? (
                  <EmptyState
                    title="لسه مفيش أماكن في المنطقة دي."
                    icon="storefront-outline"
                  />
                ) : (
                  <>
                    <View style={styles.section}>
                      <SectionHeader title="كل اللي حواليك" />
                      <CategoryGrid
                        items={gridItems}
                        lead={lead?.key}
                        leadKicker={
                          lead?.reason === 'busiest'
                            ? 'الأكتر فتح دلوقتي'
                            : daytime
                              ? 'الأنسب دلوقتي، بالنهار'
                              : 'الأنسب دلوقتي، بالليل'
                        }
                        leadIcon={
                          lead?.reason === 'busiest'
                            ? 'flash'
                            : daytime
                              ? 'sunny'
                              : 'moon'
                        }
                      />
                    </View>
                    {/* One contextual card at a time: doctors by day, pharmacies at night. */}
                    {daytime ? <DoctorsTodayCard /> : <NightPharmacyCard />}
                    <View style={styles.section}>
                      <SectionHeader
                        title="فاتح دلوقتي قريب منك"
                        action={
                          open.length > OPEN_NOW_LIMIT && !showAll
                            ? { label: 'الكل', onPress: () => setShowAll(true) }
                            : undefined
                        }
                      />
                      {openNow.isPending ? (
                        <View testID="home-open-skeleton">
                          <ListSection>
                            <SkeletonRow />
                            <SkeletonRow />
                            <SkeletonRow />
                          </ListSection>
                        </View>
                      ) : openNow.isError ? (
                        <ErrorState onRetry={openNow.refetch} />
                      ) : open.length === 0 ? (
                        <EmptyState
                          title="مفيش أماكن فاتحة دلوقتي."
                          helper="جرّب تدوّر باسم المكان أو النوع."
                          icon="moon-outline"
                          action={{
                            label: 'ابحث',
                            onPress: () => router.push('/search'),
                          }}
                        />
                      ) : (
                        <ListSection>
                          {(showAll ? open : open.slice(0, OPEN_NOW_LIMIT)).map(
                            (p) => (
                              <OpenNowRow key={p.id} place={p} />
                            ),
                          )}
                        </ListSection>
                      )}
                    </View>
                  </>
                )}
              </>
            )}
          </Animated.View>
        </ScrollView>
        <ArcRefreshIndicator refreshing={refreshing} />
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: {
      paddingTop: space.md,
      gap: space.lg,
    },
    body: { gap: space.xl },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    location: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      minHeight: 44,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      backgroundColor: t.colors.surface,
    },
    tilesSkeleton: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
    section: { gap: space.lg },
  })
