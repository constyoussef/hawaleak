import { useState } from 'react'
import { StyleSheet, View, StatusBar, Alert } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { MapHeader } from '../../src/components/map/MapHeader'
import { MapFilterBar } from '../../src/components/map/MapFilterBar'
import { InteractiveMapView } from '../../src/components/map/InteractiveMapView'
import { MapPlaceCard } from '../../src/components/map/MapPlaceCard'
import {
  MOCK_MAP_PLACES,
  MapPlace,
} from '../../src/components/map/mockMapPlaces'

export default function MapScreen() {
  const [places, setPlaces] = useState<MapPlace[]>(MOCK_MAP_PLACES)
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('place-1')
  const [searchQuery, setSearchQuery] = useState<string>('')

  const selectedPlace =
    places.find((p) => p.id === selectedPlaceId) || places[0]

  const handleToggleBookmark = (targetPlace: MapPlace) => {
    setPlaces((prev) =>
      prev.map((p) =>
        p.id === targetPlace.id ? { ...p, isSaved: !p.isSaved } : p,
      ),
    )
  }

  const handleDirections = (targetPlace: MapPlace) => {
    Alert.alert('الاتجاهات', `جاري فتح الاتجاهات إلى ${targetPlace.name}`)
  }

  const handleDetails = (targetPlace: MapPlace) => {
    Alert.alert('التفاصيل', `تفاصيل ${targetPlace.name}`)
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0F111A" />

      {/* Map Layer */}
      <InteractiveMapView
        places={places}
        selectedPlaceId={selectedPlaceId}
        onSelectPlace={(place) => setSelectedPlaceId(place.id)}
      />

      {/* Floating Top Controls Header & Filters */}
      <SafeAreaView style={styles.topSafeArea}>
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
      </SafeAreaView>

      {/* Bottom Floating Place Card Overlay */}
      {selectedPlace && (
        <MapPlaceCard
          place={selectedPlace}
          onPressDirections={handleDirections}
          onPressDetails={handleDetails}
          onToggleBookmark={handleToggleBookmark}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F111A',
  },
  topSafeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
  },
})
