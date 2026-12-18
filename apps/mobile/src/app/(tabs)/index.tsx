import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import {
  AppText,
  ArcRefresh,
  ArcRefreshIndicator,
  EmptyState,
  ErrorState,
  SectionHeader,
  Skeleton,
  Wordmark,
} from '@/components/ui'
import { buildGridItems } from '@/components/home/CategoryGrid'
import { CategoryChips } from '@/components/home/CategoryChips'
import { QuickFilters } from '@/components/home/QuickFilters'
import { NightPharmaciesCard } from '@/components/home/NightPharmaciesCard'
import { RecentSearchChips } from '@/components/home/RecentSearchChips'
import { DeliveryStrip } from '@/components/home/DeliveryStrip'
import { AskAroundCard } from '@/components/home/AskAroundCard'
import { LocationRow } from '@/components/home/LocationRow'
import { SavedStrip } from '@/components/home/SavedStrip'
import { HomeSearch } from '@/components/home/HomeSearch'
import { OpenNowRow } from '@/components/home/OpenNowRow'
import { DoctorsTodayCard } from '@/components/doctors/DoctorsTodayCard'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { NoAreaPanel } from '@/components/areas/NoAreaPanel'
import { useArea, useAreaStartup } from '@/hooks/useArea'
import { useUserLocation } from '@/hooks/useUserLocation'
import { useAreaStore } from '@/store/useAreaStore'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { useCategories } from '@/hooks/useCategories'
import { useHomeStrings } from '@/i18n/home'
import { isDoctorsCardHours } from '@/lib/doctors'
import { radius, space, useMotion, useTheme, useThemedStyles, type Theme } from '@/theme'

/** First open places shown on home; "All" opens the full list. */
const OPEN_NOW_LIMIT = 5

/** Screen margin: 20 on 360dp and wider, 16 below. */
const WIDE_SCREEN = 360

/** Home: where am I, what do I need, what is open now. */
export default function HomeScreen() {
  const { colors } = useTheme()
  const { locale } = useLocale()
  const s = useHomeStrings()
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
  const { location, resolved, status, canAskAgain, request } = useUserLocation()
  const openNow = useBrowse({ openNow: true }, { enabled: !!area.data })
  const [refreshing, setRefreshing] = useState(false)
  const [showAll, setShowAll] = useState(false)

  // Every active category, not only those with places here: an empty one stays and says it is coming.
  const categories = useCategories()
  const open = useMemo(() => flattenBrowse(openNow.data).items, [openNow.data])
  const doctorsQuery = useDoctors({ pageSize: 1 }, { enabled: !!area.data })
  // Unknown (not 0) until the request answers, so a loading tile is not shown as "coming".
  const doctorsTotal = doctorsQuery.data ? flattenDoctors(doctorsQuery.data).total : undefined

  // The time-relevant tile leads: doctors by day, pharmacies at night (same
  // Cairo-hour rule as the context card), only when that tile exists.
  const daytime = isDoctorsCardHours()
  const supportsDoctors = categories.some((c) => c.supportsDoctors)
  const counts = useMemo(
    () => Object.fromEntries((area.data?.categories ?? []).map((c) => [c.slug, c.count])),
    [area.data],
  )
  const gridItems = useMemo(
    () =>
      buildGridItems({
        categories,
        counts,
        doctorsTotal,
        locale,
        onCategory: (c) => router.push(`/category/${c.slug}`),
        onDoctors: supportsDoctors ? () => router.push('/doctors') : undefined,
      }),
    [categories, counts, doctorsTotal, locale, supportsDoctors, router],
  )
  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([area.refetch(), openNow.refetch(), doctorsQuery.refetch()])
    } finally {
      setRefreshing(false)
    }
  }

  const areaName = area.data
    ? locale === 'en'
      ? area.data.nameEn || area.data.nameAr
      : area.data.nameAr
    : ''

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
                accessibilityLabel={s.areaButtonLabel({ name: areaName })}
                accessibilityHint={s.areaButtonHint}
                hitSlop={8}
              >
                {/* The prototype's peach dot marks a GPS-chosen area; the store
                    does not record how the area was chosen, so it is omitted. */}
                <AppText variant="label" color="ink2" dense numberOfLines={1}>
                  {areaName}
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
            <HomeSearch placeholder={s.searchPlaceholder} onPress={() => router.push('/search')} />
            {resolved && status !== 'granted' ? (
              <LocationRow canAskAgain={canAskAgain} onRequest={() => void request()} />
            ) : null}
            {area.isPending ? (
              <View testID="home-tiles-skeleton" style={styles.tilesSkeleton}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} width={104} height={40} radius={radius.pill} />
                ))}
              </View>
            ) : area.isError ? (
              <ErrorState onRetry={area.refetch} />
            ) : categories.length === 0 ? (
              <EmptyState
                title={s.emptyAreaTitle}
                icon="storefront-outline"
              />
            ) : (
              <>
                <CategoryChips items={gridItems} margin={margin} />
                <QuickFilters />
                <NightPharmaciesCard />
                <View style={styles.section}>
                  <SectionHeader
                    title={s.openNowTitle}
                    action={
                      open.length > OPEN_NOW_LIMIT && !showAll
                        ? { label: s.allAction, onPress: () => setShowAll(true) }
                        : undefined
                    }
                  />
                  {openNow.isPending ? (
                    <View testID="home-open-skeleton" style={styles.cards}>
                      <Skeleton height={142} radius={18} />
                      <Skeleton height={142} radius={18} />
                      <Skeleton height={142} radius={18} />
                    </View>
                  ) : openNow.isError ? (
                    <ErrorState onRetry={openNow.refetch} />
                  ) : open.length === 0 ? (
                    <EmptyState
                      title={s.noOpenTitle}
                      helper={s.noOpenHelper}
                      icon="moon-outline"
                      action={{
                        label: s.searchAction,
                        onPress: () => router.push('/search'),
                      }}
                    />
                  ) : (
                    <View style={styles.cards}>
                      {(showAll ? open : open.slice(0, OPEN_NOW_LIMIT)).map((p) => (
                        <OpenNowRow key={p.id} place={p} />
                      ))}
                    </View>
                  )}
                </View>
                {/* By day the doctors card; at night the pharmacies card sits under the filters. */}
                {daytime ? <DoctorsTodayCard /> : null}
                <RecentSearchChips margin={margin} />
                <SavedStrip margin={margin} />
                <DeliveryStrip margin={margin} enabled={!!area.data} />
                <AskAroundCard />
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
    tilesSkeleton: { flexDirection: 'row', gap: space.sm, overflow: 'hidden' },
    section: { gap: space.lg },
    cards: { gap: space.md },
  })
