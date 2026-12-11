import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  type ComponentRef,
} from 'react'
import { StyleSheet, View } from 'react-native'
import type { Camera, ShapeSource } from '@rnmapbox/maps'
import type { PublicPlace } from '@hawaleak/types'
import type { LatLng } from '@/hooks/useUserLocation'
import { MAP_STYLE, loadMapbox } from '@/lib/mapbox'
import { useTheme } from '@/theme'
import { Arc } from '@/components/ui'
import {
  SELECTED_ARC_SIZE,
  boundsOf,
  clusterCountStyle,
  clusterLayerStyle,
  pinLayerStyle,
  toPinCollection,
  userDotStyle,
  userHaloStyle,
} from './mapFeatures'

export interface PlacesMapHandle {
  /** Fly to the user's position. */
  recenter: (to: LatLng) => void
}

interface PlacesMapProps {
  places: PublicPlace[]
  selectedId?: string
  onSelect: (id: string) => void
  /** A tap on the map itself, away from any pin. */
  onMapPress: () => void
  userLocation?: LatLng | null
  /** Space the floating header and place card cover, so fitted pins stay visible. */
  padding: { top: number; bottom: number }
}

const EDGE = 48
const FLY_MS = 500

/**
 * The real Mapbox map: clustered pins in the category colour (grey when
 * closed), the selected pin enlarged with a brand arc, the user's position
 * as a peach `warm` dot with a halo. Every colour comes from the palette.
 * Render only when `loadMapbox()` returned the SDK.
 */
export const PlacesMap = forwardRef<PlacesMapHandle, PlacesMapProps>(
  function PlacesMap(
    { places, selectedId, onSelect, onMapPress, userLocation, padding },
    ref,
  ) {
    const Mapbox = loadMapbox()!.default
    const theme = useTheme()
    const { colors } = theme
    const camera = useRef<ComponentRef<typeof Camera>>(null)
    const source = useRef<ShapeSource>(null)

    const selectedPlace = useMemo(
      () => places.find((p) => p.id === selectedId),
      [places, selectedId],
    )
    const shape = useMemo(
      () => toPinCollection(places, theme),
      [places, theme],
    )
    // Fit the places once per result set, not on every selection.
    const bounds = useMemo(() => {
      const b = boundsOf(userLocation ? [...places, userLocation] : places)
      return b ? { ne: b[0], sw: b[1] } : undefined
    }, [places, userLocation])

    useImperativeHandle(ref, () => ({
      recenter: (to) =>
        camera.current?.setCamera({
          centerCoordinate: [to.lng, to.lat],
          zoomLevel: 15,
          animationDuration: FLY_MS,
        }),
    }))

    const onSourcePress = async (e: { features: GeoJSON.Feature[] }) => {
      const feature = e.features[0]
      if (!feature) return
      const props = feature.properties ?? {}
      if (props.cluster && feature.geometry.type === 'Point') {
        const zoom = await source.current?.getClusterExpansionZoom(feature)
        camera.current?.setCamera({
          centerCoordinate: feature.geometry.coordinates,
          zoomLevel: zoom ?? 15,
          animationDuration: FLY_MS,
        })
        return
      }
      if (typeof props.id === 'string') onSelect(props.id)
    }

    return (
      <Mapbox.MapView
        testID="places-map"
        style={StyleSheet.absoluteFill}
        styleURL={MAP_STYLE[theme.scheme]}
        scaleBarEnabled={false}
        compassEnabled={false}
        pitchEnabled={false}
        attributionPosition={{ bottom: 8, left: 8 }}
        logoPosition={{ bottom: 8, left: 96 }}
        onPress={onMapPress}
      >
        <Mapbox.Camera
          ref={camera}
          bounds={bounds}
          padding={{
            paddingTop: padding.top + EDGE,
            paddingBottom: padding.bottom + EDGE,
            paddingLeft: EDGE,
            paddingRight: EDGE,
          }}
          maxZoomLevel={16}
          animationDuration={0}
        />
        {userLocation ? (
          <Mapbox.ShapeSource
            id="you"
            shape={{
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Point',
                coordinates: [userLocation.lng, userLocation.lat],
              },
            }}
          >
            <Mapbox.CircleLayer id="you-halo" style={userHaloStyle(colors)} />
            <Mapbox.CircleLayer id="you-dot" style={userDotStyle(colors)} />
          </Mapbox.ShapeSource>
        ) : null}
        <Mapbox.ShapeSource
          id="places"
          ref={source}
          shape={shape}
          cluster
          clusterRadius={44}
          clusterMaxZoomLevel={15}
          onPress={onSourcePress}
          hitbox={{ width: 44, height: 44 }}
        >
          <Mapbox.CircleLayer
            id="place-clusters"
            filter={['has', 'point_count']}
            style={clusterLayerStyle(colors)}
          />
          <Mapbox.SymbolLayer
            id="place-cluster-count"
            filter={['has', 'point_count']}
            style={clusterCountStyle(colors)}
          />
          <Mapbox.CircleLayer
            id="place-pins"
            filter={['!', ['has', 'point_count']]}
            style={pinLayerStyle(colors, selectedId)}
          />
        </Mapbox.ShapeSource>
        {selectedPlace ? (
          <Mapbox.MarkerView
            id="selected-arc"
            coordinate={[selectedPlace.lng, selectedPlace.lat]}
            allowOverlap
          >
            <View pointerEvents="none">
              <Arc size={SELECTED_ARC_SIZE} thickness={3} />
            </View>
          </Mapbox.MarkerView>
        ) : null}
      </Mapbox.MapView>
    )
  },
)
