import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { MapPlace } from './mockMapPlaces'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window')

interface InteractiveMapViewProps {
  places: MapPlace[]
  selectedPlaceId: string
  onSelectPlace: (place: MapPlace) => void
}

export const InteractiveMapView: React.FC<InteractiveMapViewProps> = ({
  places,
  selectedPlaceId,
  onSelectPlace,
}) => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  // Relative position mapping for custom grid visual placement
  const getMarkerPosition = (index: number) => {
    const positions = [
      { top: SCREEN_HEIGHT * 0.46, right: SCREEN_WIDTH * 0.22 }, // Cafe Sukoon
      { top: SCREEN_HEIGHT * 0.58, right: SCREEN_WIDTH * 0.45 }, // Bayt Al-Shami
      { top: SCREEN_HEIGHT * 0.28, right: SCREEN_WIDTH * 0.72 }, // Pharmacy
      { top: SCREEN_HEIGHT * 0.38, right: SCREEN_WIDTH * 0.15 }, // Supermarket
    ]
    return positions[index % positions.length]
  }

  const renderCategoryIcon = (iconType: string, selected: boolean) => {
    const color = selected ? colors.onBrand : colors.ink
    switch (iconType) {
      case 'cafe':
        return <Ionicons name="cafe" size={20} color={color} />
      case 'restaurant':
        return <Ionicons name="restaurant" size={18} color={color} />
      case 'medical':
        return <Ionicons name="medkit" size={18} color={color} />
      case 'cart':
        return <Ionicons name="cart" size={18} color={color} />
      default:
        return <Ionicons name="location" size={18} color={color} />
    }
  }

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

      {/* Cluster Marker (e.g. 12 venues cluster) */}
      <View
        style={[
          styles.clusterMarker,
          { top: SCREEN_HEIGHT * 0.29, right: SCREEN_WIDTH * 0.42 },
        ]}
      >
        <Text style={styles.clusterText}>12</Text>
      </View>

      {/* Small Glowing Dot Pin */}
      <View
        style={[
          styles.dotMarker,
          { top: SCREEN_HEIGHT * 0.21, right: SCREEN_WIDTH * 0.75 },
        ]}
      />

      {/* Render Map Places Pins */}
      {places.map((place, index) => {
        const isSelected = place.id === selectedPlaceId
        const pos = getMarkerPosition(index)

        return (
          <TouchableOpacity
            key={place.id}
            style={[styles.markerContainer, pos]}
            onPress={() => onSelectPlace(place)}
            activeOpacity={0.85}
          >
            {/* Marker Circle */}
            <View
              style={[
                styles.markerCircle,
                isSelected
                  ? styles.selectedMarkerCircle
                  : styles.unselectedMarkerCircle,
              ]}
            >
              {renderCategoryIcon(place.icon, isSelected)}
            </View>

            {/* Label Tooltip */}
            <View style={styles.labelTooltip}>
              <Text style={styles.labelText}>{place.name}</Text>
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
    clusterMarker: {
      position: 'absolute',
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: t.colors.surface,
      borderWidth: 2,
      borderColor: t.colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: t.glass.shadow.color,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.6,
      shadowRadius: 8,
      elevation: 8,
      zIndex: 10,
    },
    clusterText: {
      color: t.colors.ink,
      fontSize: 16,
      fontWeight: '800',
      fontFamily: 'Cairo',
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
