import { useEffect, useState } from 'react'
import * as Location from 'expo-location'

export type LatLng = { lat: number; lng: number }

/**
 * The user's position, or null when permission is denied, location is off
 * or it fails — screens must work without it (no distances, trending
 * instead of nearby). Never hardcode coordinates as a fallback.
 */
export function useUserLocation() {
  const [location, setLocation] = useState<LatLng | null>(null)
  const [resolved, setResolved] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync()
        if (status !== 'granted') return
        // A cached fix is only used when recent: an old one can be from
        // another city (seen on the simulator: Cupertino, 12,000 km away).
        const pos =
          (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 })) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }))
        if (!cancelled && pos) setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      } catch {
        // Denied, disabled or unavailable: stay null.
      } finally {
        if (!cancelled) setResolved(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  /** `resolved` is false until permission/position settles — avoids a nearby→trending flicker. */
  return { location, resolved }
}
