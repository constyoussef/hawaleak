import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import {
  AppText,
  Arc,
  ArcRefresh,
  ArcRefreshIndicator,
  EmptyState,
  ErrorState,
  ListSection,
  SearchField,
  SectionHeader,
  Skeleton,
  SkeletonRow,
  Wordmark,
} from '@/components/ui'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { NightPharmacyCard } from '@/components/places/NightPharmacyCard'
import { DoctorsTodayCard } from '@/components/doctors/DoctorsTodayCard'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { PlaceCard } from '@/components/places/PlaceCard'
import { NoAreaPanel } from '@/components/areas/NoAreaPanel'
import { useArea, useAreaStartup } from '@/hooks/useArea'
import { useUserLocation } from '@/hooks/useUserLocation'
import { useAreaStore } from '@/store/useAreaStore'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { isDoctorsCardHours } from '@/lib/doctors'
import { radius, space, useMotion, useTheme, useThemedStyles, type Theme } from '@/theme'

/** First open places shown on home; "الكل" opens the full list. */
const OPEN_NOW_LIMIT = 5

/** Screen margin: 20 on 360dp and wider, 16 below. */
const WIDE_SCREEN = 360

/** Home: where am I, what do I need, what is open now. */
export default function HomeScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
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

  const allCategories = useCategories()
  const categories = useMemo(() => visibleCategories(allCategories, area.data), [allCategories, area.data])
  const open = useMemo(() => flattenBrowse(openNow.data).items, [openNow.data])

  // The time-relevant tile leads: doctors by day, pharmacies at night (same
  // Cairo-hour rule as the context card), only when that tile exists.
  const daytime = isDoctorsCardHours()
  const featured = daytime
    ? categories.some((c) => c.supportsDoctors)
      ? 'doctors'
      : undefined
    : categories.some((c) => c.slug === 'pharmacy')
      ? 'pharmacy'
      : undefined

  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([area.refetch(), openNow.refetch()])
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
          refreshControl={<ArcRefresh refreshing={refreshing} onRefresh={refresh} />}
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
            <View style={styles.headline}>
              <AppText variant="display" accessibilityRole="header" style={styles.headlineText}>
                محتاج إيه؟
              </AppText>
              <Arc size={72} dot={12} />
            </View>

            <SearchField
              placeholder="دوا، أكل، دكتور…"
              accessibilityLabel="ابحث"
              style={styles.search}
              onPress={() => router.push('/search')}
            />

            <View style={styles.hairline} />

            {area.isPending ? (
              <View testID="home-tiles-skeleton" style={styles.tilesSkeleton}>
                <Skeleton width="47%" height={96} radius={radius.md} />
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} width="22.5%" height={96} radius={radius.md} />
                ))}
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
                <CategoryTiles
                  categories={categories}
                  featured={featured}
                  onPress={(c) => router.push(`/category/${c.slug}`)}
                  onDoctorsPress={
                    categories.some((c) => c.supportsDoctors)
                      ? () => router.push('/doctors')
                      : undefined
                  }
                />
                {/* One contextual card at a time: doctors by day, pharmacies at night. */}
                {daytime ? (
                  <DoctorsTodayCard />
                ) : (
                  <NightPharmacyCard />
                )}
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
                      {(showAll ? open : open.slice(0, OPEN_NOW_LIMIT)).map((p) => (
                        <PlaceCard key={p.id} place={p} variant="compact" />
                      ))}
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
    body: { gap: space.lg },
    headline: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headlineText: { flexShrink: 1 },
    hairline: { height: 1, backgroundColor: t.colors.hairline },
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
    search: { alignSelf: 'stretch' },
    tilesSkeleton: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    section: { gap: space.md },
  })
