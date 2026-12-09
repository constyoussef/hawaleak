import { useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import {
  AppText,
  EmptyState,
  ErrorState,
  ListSection,
  SearchField,
  SectionHeader,
  Skeleton,
  SkeletonRow,
} from '@/components/ui'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { NightPharmacyCard } from '@/components/places/NightPharmacyCard'
import { DoctorsTodayCard } from '@/components/doctors/DoctorsTodayCard'
import { PlaceCard } from '@/components/places/PlaceCard'
import { NoAreaPanel } from '@/components/areas/NoAreaPanel'
import { useArea, useAreaStartup } from '@/hooks/useArea'
import { useUserLocation } from '@/hooks/useUserLocation'
import { useAreaStore } from '@/store/useAreaStore'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { isDoctorsCardHours } from '@/lib/doctors'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** First open places shown on home; "الكل" opens the full list. */
const OPEN_NOW_LIMIT = 5

/** Home: where am I, what do I need, what is open now. */
export default function HomeScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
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
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.accent}
            />
          }
        >
          <View style={styles.top}>
            <AppText variant="title1" color="brandText">
              حواليك
            </AppText>
            {area.data ? (
              <Pressable
                style={styles.location}
                onPress={() => router.push('/areas')}
                accessibilityRole="button"
                accessibilityLabel={`المنطقة: ${area.data.nameAr}`}
                accessibilityHint="غيّر المنطقة"
                hitSlop={8}
              >
                <Ionicons name="location" size={18} color={colors.ink2} />
                <AppText variant="label" color="ink2" dense numberOfLines={1}>
                  {area.data.nameAr}
                </AppText>
                <Ionicons name="chevron-down" size={16} color={colors.ink2} />
              </Pressable>
            ) : null}
          </View>

          {!area.isPending && !area.isError && !area.data ? (
            <NoAreaPanel
              start={area.start}
              areas={area.areas}
              location={location}
              onSelect={(slug) => useAreaStore.getState().choose(slug)}
            />
          ) : (
            <>
            <AppText variant="largeTitle" accessibilityRole="header">
              محتاج إيه؟
            </AppText>

            <SearchField
              placeholder="دوا، أكل، دكتور…"
              accessibilityLabel="ابحث"
              style={styles.search}
              onPress={() => router.push('/search')}
            />

            {area.isPending ? (
              <View testID="home-tiles-skeleton" style={styles.tilesSkeleton}>
                {[0, 1, 2, 3].map((i) => (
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
                  onPress={(c) => router.push(`/category/${c.slug}`)}
                  onDoctorsPress={
                    categories.some((c) => c.supportsDoctors)
                      ? () => router.push('/doctors')
                      : undefined
                  }
                />
                {/* One contextual card at a time: doctors by day, pharmacies at night. */}
                {isDoctorsCardHours() ? (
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
        </ScrollView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: {
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.xxl,
      gap: space.lg,
    },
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
    },
    search: {
      minHeight: 52,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: t.colors.separator,
      shadowOpacity: 0,
      elevation: 0,
    },
    tilesSkeleton: { flexDirection: 'row', gap: space.sm },
    section: { gap: space.md },
  })
