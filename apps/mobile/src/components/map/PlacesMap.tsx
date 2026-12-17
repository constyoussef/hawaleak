import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Camera, ShapeSource } from '@rnmapbox/maps'
import type { PublicPlace } from '@hawaleak/types'
import type { LatLng } from '@/hooks/useUserLocation'
import { MAP_STYLE, loadMapbox } from '@/lib/mapbox'
import { bboxFromCorners, type Bbox } from '@/lib/mapBounds'
import { useTheme } from '@/theme'
import { Arc } from '@/components/ui'
import {
  ORNAMENT_GAP,
  PIN_GLYPH_FILTER,
  SELECTED_ARC_SIZE,
  SELECTED_PIN_GLYPH,
  clusterCountStyle,
  clusterLayerStyle,
  ornamentPositions,
  pinGlyphStyle,
  pinImageName,
  pinIconNames,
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
  /** Called when the camera settles, with the visible rectangle (feeds `/places/in-bounds`). */
  onRegionChange?: (region: Bbox) => void
  /**
   * Fit the camera to every pin (and the user) whenever the pins change. For
   * a fixed result set (the AI answer); the Map tab leaves it off, because
   * there the view drives the results.
   */
  fitToPlaces?: boolean
}

/** Where the map opens without a GPS fix: Faqous, the pilot area. */
const DEFAULT_CENTER: LatLng = { lat: 30.7283, lng: 31.797 }
const START_ZOOM = 14

const EDGE = 48
const styles = StyleSheet.create({
  glyph: {
    width: SELECTED_PIN_GLYPH,
    height: SELECTED_PIN_GLYPH,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
const FLY_MS = 500

/**
 * The real Mapbox map: clustered pins in the category colour (grey when
 * closed), the selected pin enlarged with a brand arc, the user's position
 * as a peach `warm` dot with a halo. Every colour comes from the palette.
 * Render only when `loadMapbox()` returned the SDK.
 */
export const PlacesMap = forwardRef<PlacesMapHandle, PlacesMapProps>(
  function PlacesMap(
    {
      places,
      selectedId,
      onSelect,
      onMapPress,
      userLocation,
      padding,
      onRegionChange,
      fitToPlaces = false,
    },
    ref,
  ) {
    const Mapbox = loadMapbox()!.default
    const theme = useTheme()
    const { colors } = theme
    const insets = useSafeAreaInsets()
    const camera = useRef<ComponentRef<typeof Camera>>(null)
    const source = useRef<ShapeSource>(null)

    const selectedPlace = useMemo(
      () => places.find((p) => p.id === selectedId),
      [places, selectedId],
    )
    // Glyph images are snapshots of an Ionicons view: capture them only once
    // the icon font is loaded, or they'd bake in blank squares. Until then
    // (or if loading fails) the pins are plain circles.
    const [glyphsReady, setGlyphsReady] = useState(false)
    useEffect(() => {
      let live = true
      Ionicons.loadFont()
        .then(() => live && setGlyphsReady(true))
        .catch(() => {})
      return () => {
        live = false
      }
    }, [])
    const iconNames = useMemo(() => pinIconNames(places), [places])
    const shape = useMemo(
      () => toPinCollection(places, theme),
      [places, theme],
    )
    // The camera opens on the user (or the pilot area) and then belongs to
    // the user: results follow the view, so the view must not follow results.
    const start = userLocation ?? DEFAULT_CENTER
    const centered = useRef(!!userLocation)
    useEffect(() => {
      if (!userLocation || centered.current) return
      centered.current = true
      camera.current?.setCamera({
        centerCoordinate: [userLocation.lng, userLocation.lat],
        zoomLevel: START_ZOOM,
        animationDuration: 0,
      })
    }, [userLocation])

    // A fixed result set: frame every pin and the user once the map has
    // loaded (the camera ignores calls before that), and again when they change.
    const [mapReady, setMapReady] = useState(false)
    useEffect(() => {
      if (!fitToPlaces || !mapReady) return
      const points = places.map((p) => [p.lng, p.lat] as const)
      if (userLocation) points.push([userLocation.lng, userLocation.lat])
      if (points.length < 2) return
      const lngs = points.map((pt) => pt[0])
      const lats = points.map((pt) => pt[1])
      // Padding as [top, end, bottom, start] in screen space: symmetric sides.
      camera.current?.fitBounds(
        [Math.max(...lngs), Math.max(...lats)],
        [Math.min(...lngs), Math.min(...lats)],
        [padding.top + EDGE, EDGE, padding.bottom + EDGE, EDGE],
        FLY_MS,
      )
    }, [fitToPlaces, mapReady, places, userLocation, padding.top, padding.bottom])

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

    // Mapbox requires its logo and attribution to stay visible: sit just above
    // the tab bar (and card). iOS measures from the safe area, Android from the edge.
    const ornaments = ornamentPositions(
      padding.bottom +
        ORNAMENT_GAP -
        (Platform.OS === 'ios' ? insets.bottom : 0),
    )

    return (
      // Keyed by scheme: switching Day/Night swaps the style while the layers are
      // updated for the new colours, and Mapbox logs "Layer 'place-pins' is not in
      // style". A fresh map per scheme loads each style with its own layers.
      <Mapbox.MapView
        key={theme.scheme}
        testID="places-map"
        style={StyleSheet.absoluteFill}
        styleURL={MAP_STYLE[theme.scheme]}
        scaleBarEnabled={false}
        compassEnabled={false}
        pitchEnabled={false}
        localizeLabels={{ locale: 'ar' }}
        {...ornaments}
        onPress={onMapPress}
        onDidFinishLoadingMap={() => setMapReady(true)}
        onMapIdle={(state) =>
          onRegionChange?.(
            bboxFromCorners(state.properties.bounds.ne, state.properties.bounds.sw),
          )
        }
      >
        <Mapbox.Camera
          ref={camera}
          defaultSettings={{
            centerCoordinate: [start.lng, start.lat],
            zoomLevel: START_ZOOM,
          }}
          maxZoomLevel={19}
        />
        {glyphsReady && iconNames.length > 0 ? (
          <Mapbox.Images>
            {iconNames.map((name) => (
              <Mapbox.Image key={name} name={pinImageName(name)}>
                <View style={styles.glyph} collapsable={false}>
                  <Ionicons
                    name={name}
                    size={SELECTED_PIN_GLYPH}
                    color={colors.surface}
                  />
                </View>
              </Mapbox.Image>
            ))}
          </Mapbox.Images>
        ) : null}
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
          <Mapbox.SymbolLayer
            id="place-pin-glyphs"
            filter={PIN_GLYPH_FILTER}
            style={pinGlyphStyle(selectedId)}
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
