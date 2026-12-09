import { useMemo, useRef, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { PublicPlace } from '@hawaleak/types'
import {
  AppText,
  Banner,
  EmptyState,
  ErrorState,
  ListSection,
  SkeletonRow,
} from '@/components/ui'
import { BottomOverlay } from '@/components/layout/BottomOverlay'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { GroupedItem } from '@/components/places/GroupedItem'
import { PlaceCard } from '@/components/places/PlaceCard'
import { MapFilterBar } from '@/components/map/MapFilterBar'
import { MapHeader } from '@/components/map/MapHeader'
import { MapPlaceCard } from '@/components/map/MapPlaceCard'
import { PlacesMap, type PlacesMapHandle } from '@/components/map/PlacesMap'
import {
  DEFAULT_MAP_FILTERS,
  filterMapPlaces,
  type MapFilters,
} from '@/components/map/mapFeatures'
import { useNearbyPlaces } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useUserLocation } from '@/hooks/useUserLocation'
import { placeCategory } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { openDirections } from '@/lib/directions'
import { loadMapbox } from '@/lib/mapbox'
import { useSavedStore } from '@/store/useSavedStore'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** Room the floating header + chips and the place card take over the map. */
const HEADER_H = 132
const CARD_H = 200

export default function MapScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const styles = useThemedStyles(makeStyles)
  const map = useRef<PlacesMapHandle>(null)
  const [filters, setFilters] = useState<MapFilters>(DEFAULT_MAP_FILTERS)
  const [selectedId, setSelectedId] = useState<string>()
  const { location } = useUserLocation()
  const nearby = useNearbyPlaces({ limit: 30, radiusKm: 25 })
  const save = useSavePlace()
  const saved = useSavedStore((s) => s.saved)
  const hasMap = loadMapbox() !== null

  const places = useMemo(
    () => filterMapPlaces(nearby.places, filters),
    [nearby.places, filters],
  )
  const allCategories = useCategories()
  // Chips for the categories on the map, in admin order (unknown ones last).
  const categories = useMemo(() => {
    const order = new Map(allCategories.map((c) => [c.slug, c.sort]))
    const seen = new Map(nearby.places.map((p) => [placeCategory(p).slug, placeCategory(p)]))
    return [...seen.values()]
      .filter((c) => c.slug)
      .sort((a, b) => (order.get(a.slug) ?? 1e9) - (order.get(b.slug) ?? 1e9))
  }, [nearby.places, allCategories])
  const selected = places.find((p) => p.id === selectedId)
  const filtered = filters.openNow || filters.category !== null

  const goSearch = () => router.push('/search')
  const goDetails = (p: PublicPlace) => router.push(`/place/${p.id}`)
  const toggleSaved = (p: PublicPlace) =>
    save.mutate({ id: p.id, on: !saved[p.id] })
  const clearFilters = () => setFilters(DEFAULT_MAP_FILTERS)

  const header = (
    <>
      <MapHeader
        onSearchPress={goSearch}
        onRecenter={
          hasMap && location ? () => map.current?.recenter(location) : undefined
        }
      />
      <MapFilterBar
        filters={filters}
        onChange={(next) => {
          setFilters(next)
          setSelectedId(undefined)
        }}
        categories={categories}
        floating={hasMap}
      />
    </>
  )

  // No token or no native module in this build: the same places as a list.
  if (!hasMap) {
    return (
      <View style={styles.screen}>
        <ScreenSafeArea>
          {header}
          {nearby.isLoading ? (
            <View testID="map-list-skeleton" style={styles.pad}>
              <ListSection>
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
              </ListSection>
            </View>
          ) : nearby.isError && places.length === 0 ? (
            <View style={styles.pad}>
              <ErrorState onRetry={nearby.refetch} />
            </View>
          ) : (
            <FlatList
              testID="map-list"
              data={places}
              keyExtractor={(p) => p.id}
              contentContainerStyle={styles.list}
              renderItem={({ item, index }) => (
                <GroupedItem index={index} count={places.length}>
                  <PlaceCard place={item} />
                </GroupedItem>
              )}
              ListEmptyComponent={
                <EmptyState
                  title="مفيش أماكن مطابقة"
                  icon="funnel-outline"
                  helper={
                    filtered
                      ? 'جرّب تشيل فلتر علشان تشوف أماكن أكتر.'
                      : 'جرّب تدوّر باسم المكان.'
                  }
                  action={
                    filtered
                      ? { label: 'شيل الفلاتر', onPress: clearFilters }
                      : { label: 'ابحث', onPress: goSearch }
                  }
                />
              }
            />
          )}
        </ScreenSafeArea>
      </View>
    )
  }

  return (
    <View style={styles.screen}>
      <PlacesMap
        ref={map}
        places={places}
        selectedId={selected?.id}
        onSelect={setSelectedId}
        onMapPress={() => setSelectedId(undefined)}
        userLocation={location}
        padding={{
          top: insets.top + HEADER_H,
          bottom: selected ? CARD_H : 0,
        }}
      />

      <View
        pointerEvents="box-none"
        style={[styles.top, { paddingTop: insets.top }]}
      >
        {header}
        {nearby.isError && nearby.places.length === 0 ? (
          <View style={styles.pad}>
            <Banner
              variant="warning"
              message="مقدرناش نجيب الأماكن."
              action={{ label: 'إعادة المحاولة', onPress: () => nearby.refetch() }}
            />
          </View>
        ) : !nearby.isLoading && places.length === 0 && filtered ? (
          <View style={styles.pad}>
            <Banner
              variant="info"
              message="مفيش أماكن مطابقة على الخريطة."
              action={{ label: 'شيل الفلاتر', onPress: clearFilters }}
            />
          </View>
        ) : null}
      </View>

      {selected ? (
        <BottomOverlay style={styles.overlay}>
          <MapPlaceCard
            place={selected}
            onDirections={openDirections}
            onDetails={goDetails}
            onToggleSaved={toggleSaved}
            onClose={() => setSelectedId(undefined)}
          />
        </BottomOverlay>
      ) : nearby.isLoading ? (
        <BottomOverlay style={styles.overlay}>
          <View style={styles.loading}>
            <AppText variant="caption" color="ink2">
              بندوّر على الأماكن اللي حواليك…
            </AppText>
          </View>
        </BottomOverlay>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    top: { position: 'absolute', top: 0, start: 0, end: 0, gap: space.sm },
    pad: { paddingHorizontal: space.lg },
    list: { paddingHorizontal: space.lg, paddingBottom: space.xxxl },
    overlay: { zIndex: 40 },
    loading: {
      alignSelf: 'center',
      marginBottom: space.lg,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      ...t.elevation.raised,
    },
  })
