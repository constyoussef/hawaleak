import { useRef, type ComponentRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { Camera, CircleLayerStyle } from '@rnmapbox/maps'
import { Button, Text } from '@/components/ui'
import { MAP_STYLE, loadMapbox } from '@/lib/mapbox'
import { distanceM, pinAdjusted, type Point } from '@/lib/pinAdjust'
import { radius, space, useTheme } from '@/theme'
import { useStaffStrings } from '@/i18n/staff'

const MAP_HEIGHT = 220
const START_ZOOM = 18
const PIN_SIZE = 38
/** Pan changes smaller than this are rounding noise, not a move. */
const MIN_MOVE_M = 1

/**
 * Mapbox circle radius (px) for a ground distance: pixels per metre doubles
 * with every zoom level (512 px tiles), so the circle stays `meters` wide.
 */
export function accuracyCircleRadius(lat: number, meters: number): CircleLayerStyle['circleRadius'] {
  const perMeterAtZoom0 = 1 / (78271.517 * Math.cos((lat * Math.PI) / 180))
  return ['interpolate', ['exponential', 2], ['zoom'], 0, meters * perMeterAtZoom0, 24, meters * perMeterAtZoom0 * 2 ** 24] as unknown as CircleLayerStyle['circleRadius']
}

interface PinAdjusterProps {
  /** The pin (the map centre). */
  lat: number
  lng: number
  /** The GPS fix (or saved point) the pin started from. */
  fixLat?: number
  fixLng?: number
  /** Accuracy of the fix; draws the circle. */
  accuracyM?: number
  onMove: (to: Point) => void
}

/**
 * Pan the map under a fixed centre pin to adjust where the door is (a
 * dragged marker is unreliable on Android). Returns null when Mapbox can't
 * run (no token or a build without it): the form stays GPS-only.
 */
export function PinAdjuster({ lat, lng, fixLat, fixLng, accuracyM, onMove }: PinAdjusterProps) {
  const pin = useStaffStrings().pin
  const Mapbox = loadMapbox()?.default
  const { colors, scheme } = useTheme()
  const camera = useRef<ComponentRef<typeof Camera>>(null)
  if (!Mapbox) return null

  const fix = { lat: fixLat ?? lat, lng: fixLng ?? lng }
  const adjusted = pinAdjusted({ lat, lng, fixLat, fixLng })
  const back = () => {
    camera.current?.setCamera({ centerCoordinate: [fix.lng, fix.lat], zoomLevel: START_ZOOM, animationDuration: 300 })
    onMove(fix)
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.map, { borderColor: colors.separator }]}>
        <Mapbox.MapView
          testID="pin-adjuster-map"
          style={StyleSheet.absoluteFill}
          styleURL={MAP_STYLE[scheme]}
          scaleBarEnabled={false}
          compassEnabled={false}
          pitchEnabled={false}
          rotateEnabled={false}
          localizeLabels={{ locale: 'ar' }}
          onMapIdle={(state) => {
            const [cLng, cLat] = state.properties.center
            if (distanceM({ lat, lng }, { lat: cLat, lng: cLng }) >= MIN_MOVE_M) onMove({ lat: cLat, lng: cLng })
          }}
        >
          {/* Re-centres only when the fix changes ("update location"), never on a pan. */}
          <Mapbox.Camera
            key={`${fix.lat},${fix.lng}`}
            ref={camera}
            defaultSettings={{ centerCoordinate: [fix.lng, fix.lat], zoomLevel: START_ZOOM }}
            animationDuration={0}
          />
          {accuracyM !== undefined ? (
            <Mapbox.ShapeSource
              id="fix-accuracy"
              shape={{
                type: 'Feature',
                properties: {},
                geometry: { type: 'Point', coordinates: [fix.lng, fix.lat] },
              }}
            >
              <Mapbox.CircleLayer
                id="fix-accuracy-circle"
                style={
                  {
                    circleColor: colors.brandText,
                    circleOpacity: 0.14,
                    circleStrokeColor: colors.brandText,
                    circleStrokeWidth: 1,
                    circleRadius: accuracyCircleRadius(fix.lat, accuracyM),
                  } as CircleLayerStyle
                }
              />
            </Mapbox.ShapeSource>
          ) : null}
        </Mapbox.MapView>
        {/* The fixed centre pin: its tip is the map centre. */}
        <View pointerEvents="none" style={styles.pinBox}>
          <Ionicons name="location" size={PIN_SIZE} color={colors.brandText} style={styles.pin} />
        </View>
      </View>
      <View style={styles.row}>
        <Text variant="caption" color={adjusted ? 'closingSoon' : 'ink2'} style={styles.flex}>
          {adjusted ? pin.adjusted : pin.hint}
        </Text>
        {adjusted ? <Button label={pin.backToGps} variant="plain" onPress={back} /> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  map: { height: MAP_HEIGHT, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  pinBox: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Lift the glyph so its tip, not its middle, sits on the centre.
  pin: { marginBottom: PIN_SIZE - 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
})
