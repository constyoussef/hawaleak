import {
  I18nManager,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { PlaceType, type PublicPlace } from '@hawaleak/types'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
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
const physicalX = (x: number) =>
  I18nManager.isRTL ? { right: x } : { left: x }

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
  const project = projectToBox(
    userLocation ? [...points, userLocation] : points,
    BOX,
  )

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
      {userLocation &&
        (() => {
          const { x, y } = project(userLocation)
          return (
            <View
              style={[styles.dotMarker, { top: y - 8 }, physicalX(x - 8)]}
            />
          )
        })()}

      {places.map((place) => {
        const isSelected = place.id === selectedPlaceId
        const { x, y } = project(place)
        return (
          <TouchableOpacity
            key={place.id}
            style={[
              styles.markerContainer,
              { top: y - MARKER / 2 },
              physicalX(x - 60),
            ]}
            onPress={() => onSelectPlace(place)}
            activeOpacity={0.85}
          >
            <View
              style={[
                styles.markerCircle,
                isSelected
                  ? styles.selectedMarkerCircle
                  : styles.unselectedMarkerCircle,
              ]}
            >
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
      borderRadius: radius.pill,
      backgroundColor: t.colors.accent,
      borderWidth: 3,
      borderColor: t.colors.surface,
      ...t.elevation.card,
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
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedMarkerCircle: {
      backgroundColor: t.colors.brand,
      ...t.elevation.overlay,
      borderWidth: 2,
      borderColor: t.colors.onBrand,
    },
    unselectedMarkerCircle: {
      backgroundColor: t.colors.surface,
      ...t.elevation.raised,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    labelTooltip: {
      marginTop: space.xs + 2,
      backgroundColor: t.colors.surface,
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    labelText: {
      ...typeScale.caption,
      color: t.colors.ink,
    },
  })
