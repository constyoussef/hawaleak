import { useState } from 'react'
import { View, Alert } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MapHeader } from '@/components/map/MapHeader'
import { MapFilterBar } from '@/components/map/MapFilterBar'
import { InteractiveMapView } from '@/components/map/InteractiveMapView'
import { MapPlaceCard } from '@/components/map/MapPlaceCard'
import { BottomOverlay } from '@/components/layout/BottomOverlay'
import { MOCK_MAP_PLACES, MapPlace } from '@/components/map/mockMapPlaces'

export default function MapScreen() {
  const insets = useSafeAreaInsets()
  const [places, setPlaces] = useState<MapPlace[]>(MOCK_MAP_PLACES)
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('place-1')
  const [searchQuery, setSearchQuery] = useState<string>('')

  const selectedPlace = places.find((p) => p.id === selectedPlaceId) || places[0]

  const handleToggleBookmark = (targetPlace: MapPlace) => {
    setPlaces((prev) =>
      prev.map((p) => (p.id === targetPlace.id ? { ...p, isSaved: !p.isSaved } : p)),
    )
  }

  const handleDirections = (targetPlace: MapPlace) => {
    Alert.alert('الاتجاهات', `جاري فتح الاتجاهات إلى ${targetPlace.name}`)
  }

  const handleDetails = (targetPlace: MapPlace) => {
    Alert.alert('التفاصيل', `تفاصيل ${targetPlace.name}`)
  }

  return (
    <View style={{ flex: 1 }}>
      {/* Map Layer */}
      <InteractiveMapView
        places={places}
        selectedPlaceId={selectedPlaceId}
        onSelectPlace={(place) => setSelectedPlaceId(place.id)}
      />

      {/* Floating Top Controls Header & Filters */}
      {/* Top padding from root insets: correct on both platforms inside native tabs. */}
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30, paddingTop: insets.top }}
      >
        <MapHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onMenuPress={() => Alert.alert('القائمة', 'قائمة الخيارات')}
          onNotificationPress={() => Alert.alert('الإشعارات', 'لا توجد إشعارات جديدة')}
        />
        <MapFilterBar onFilterPress={() => Alert.alert('الفلاتر', 'خيارات التصفية')} />
      </View>

      {/* Bottom Floating Place Card, kept above the glass tab bar */}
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
