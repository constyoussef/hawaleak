import { useState } from 'react'
import { View, Alert } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MapHeader } from '@/components/map/MapHeader'
import { MapFilterBar } from '@/components/map/MapFilterBar'
import { InteractiveMapView } from '@/components/map/InteractiveMapView'
import { MapPlaceCard } from '@/components/map/MapPlaceCard'
import { BottomOverlay } from '@/components/layout/BottomOverlay'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useNearbyPlaces } from '@/hooks/usePlaces'
import { useUserLocation } from '@/hooks/useUserLocation'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { openDirections } from '@/lib/directions'

export default function MapScreen() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [selectedId, setSelectedId] = useState<string>()
  const { location } = useUserLocation()
  const { places } = useNearbyPlaces({ limit: 30, radiusKm: 25 })
  const save = useSavePlace()
  const saved = useSavedStore((s) => s.saved)

  const selectedPlace = places.find((p) => p.id === selectedId) ?? places[0]
  const handleToggleBookmark = (p: PublicPlace) =>
    save.mutate({ id: p.id, on: !saved[p.id] })
  const handleDirections = (p: PublicPlace) => openDirections(p)
  const handleDetails = (p: PublicPlace) => router.push(`/place/${p.id}`)

  return (
    <View style={{ flex: 1 }}>
      {/* Map Layer */}
      <InteractiveMapView
        places={places}
        selectedPlaceId={selectedPlace?.id}
        onSelectPlace={(place) => setSelectedId(place.id)}
        userLocation={location}
      />

      {/* Floating Top Controls Header & Filters */}
      {/* Top padding from root insets: same on both platforms. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          paddingTop: insets.top,
        }}
      >
        <MapHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onMenuPress={() => Alert.alert('القائمة', 'قائمة الخيارات')}
          onNotificationPress={() =>
            Alert.alert('الإشعارات', 'لا توجد إشعارات جديدة')
          }
        />
        <MapFilterBar
          onFilterPress={() => Alert.alert('الفلاتر', 'خيارات التصفية')}
        />
      </View>

      {/* Bottom Floating Place Card; the JS tab bar already sits below this screen */}
      {selectedPlace && (
        <BottomOverlay style={{ zIndex: 40 }}>
          <MapPlaceCard
            place={selectedPlace}
            onPressDirections={handleDirections}
            onPressDetails={handleDetails}
            onToggleBookmark={handleToggleBookmark}
          />
        </BottomOverlay>
      )}
    </View>
  )
}
