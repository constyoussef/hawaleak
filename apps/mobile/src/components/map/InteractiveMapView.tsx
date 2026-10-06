import { I18nManager, View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { useTheme, useThemedStyles, type Theme } from '@/theme'
import { displayName } from '@/lib/format'
import type { LatLng } from '@/hooks/useUserLocation'
import { projectToBox } from './projection'

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window')

/** Screen area pins may occupy: below the floating header, above the place card. */
const BOX = {
  left: SCREEN_WIDTH * 0.14,
  right: SCREEN_WIDTH * 0.86,
  top: SCREEN_HEIGHT * 0.24,
  bottom: SCREEN_HEIGHT * 0.56,
}
const MARKER = 50

const TYPE_ICONS: Record<PlaceType, string> = {
  [PlaceType.CAFE]: 'cafe',
  [PlaceType.RESTAURANT]: 'restaurant',
  [PlaceType.PHARMACY]: 'medkit',
  [PlaceType.CLINIC]: 'medical',
  [PlaceType.BARBERSHOP]: 'cut',
  [PlaceType.GYM]: 'barbell',
}

/**
 * Placeholder map renderer (real Mapbox is a later task): pins are placed
 * from each place's real coordinates, fitted into the visible area. East is
 * always to the right, also under the app's forced RTL layout.
 */
const physicalX = (x: number) => (I18nManager.isRTL ? { right: x } : { left: x })

interface InteractiveMapViewProps {
  places: PublicPlace[]
  selectedPlaceId?: string
  onSelectPlace: (place: PublicPlace) => void
  userLocation?: LatLng | null
}

export const InteractiveMapView: React.FC<InteractiveMapViewProps> = ({
  places,
  selectedPlaceId,
  onSelectPlace,
  userLocation,
}) => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const points = places.map((p) => ({ lat: p.lat, lng: p.lng }))
  const project = projectToBox(userLocation ? [...points, userLocation] : points, BOX)

  return (
    <View style={styles.container}>
      {/* Map Grid Background Visual */}
      <View style={styles.gridOverlay}>
        {Array.from({ length: 12 }).map((_, i) => (
          <View key={`h-${i}`} style={[styles.gridLineH, { top: i * 70 }]} />
        ))}
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={`v-${i}`} style={[styles.gridLineV, { left: i * 60 }]} />
        ))}
      </View>

      {/* The user's real position, when location is allowed */}
      {userLocation && (() => {
        const { x, y } = project(userLocation)
        return <View style={[styles.dotMarker, { top: y - 8 }, physicalX(x - 8)]} />
      })()}

      {places.map((place) => {
        const isSelected = place.id === selectedPlaceId
        const { x, y } = project(place)
        return (
          <TouchableOpacity
            key={place.id}
            style={[styles.markerContainer, { top: y - MARKER / 2 }, physicalX(x - 60)]}
            onPress={() => onSelectPlace(place)}
            activeOpacity={0.85}
          >
            <View style={[styles.markerCircle, isSelected ? styles.selectedMarkerCircle : styles.unselectedMarkerCircle]}>
              <Ionicons
                name={TYPE_ICONS[place.type] as any}
                size={20}
                color={isSelected ? colors.onBrand : colors.ink}
              />
            </View>
            <View style={styles.labelTooltip}>
              <Text style={styles.labelText} numberOfLines={1}>
                {displayName(place)}
              </Text>
            </View>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      ...StyleSheet.absoluteFill,
      backgroundColor: t.colors.canvas,
    },
    gridOverlay: {
      ...StyleSheet.absoluteFill,
      opacity: 0.15,
    },
    gridLineH: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 1,
      backgroundColor: t.colors.ink3,
    },
    gridLineV: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: t.colors.ink3,
    },
    dotMarker: {
      position: 'absolute',
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: t.colors.accent,
      borderWidth: 3,
      borderColor: t.colors.surface,
      shadowColor: t.colors.accent,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 6,
      elevation: 6,
    },
    markerContainer: {
      position: 'absolute',
      width: 120,
      alignItems: 'center',
      zIndex: 15,
    },
    markerCircle: {
      width: 50,
      height: 50,
      borderRadius: 25,
      alignItems: 'center',
      justifyContent: 'center',
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 10,
      elevation: 10,
    },
    selectedMarkerCircle: {
      backgroundColor: t.colors.brand,
      shadowColor: t.colors.brand,
      shadowOpacity: 0.7,
      borderWidth: 2,
      borderColor: t.colors.onBrand,
    },
    unselectedMarkerCircle: {
      backgroundColor: t.colors.surface,
      shadowColor: t.glass.shadow.color,
      shadowOpacity: 0.5,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    labelTooltip: {
      marginTop: 6,
      backgroundColor: t.colors.surface,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    labelText: {
      color: t.colors.ink,
      fontSize: 12,
      fontWeight: '700',
      fontFamily: 'Cairo',
    },
  })
