import { useEffect } from 'react'
import { useLocationStore, type LatLng, type LocationStatus } from '@/store/useLocationStore'

export type { LatLng, LocationStatus }

/**
 * The user's position, or null when permission is not granted, location is
 * off or it fails — screens must work without it (no distances, trending
 * instead of nearby). Never hardcode coordinates as a fallback.
 *
 * Reading never prompts: the system dialog only appears when a screen calls
 * `request()` from a user action (the home's "Turn on" row). The state is
 * shared app-wide, so one grant updates every consumer.
 */
export function useUserLocation() {
  const location = useLocationStore((s) => s.location)
  const resolved = useLocationStore((s) => s.resolved)
  const status = useLocationStore((s) => s.status)
  const canAskAgain = useLocationStore((s) => s.canAskAgain)
  const request = useLocationStore((s) => s.request)
  useEffect(() => {
    void useLocationStore.getState().init()
  }, [])
  /** `resolved` is false until the permission/position settles — avoids a nearby→trending flicker. */
  return { location, resolved, status, canAskAgain, request }
}
