import * as Location from 'expo-location'
import { useAreaStore } from '@/store/useAreaStore'
import type { LocationContext } from './types'

/**
 * The location a message carries (location-and-search.md section 2,
 * expo-workspace-integration.md section 15). Foreground only, never a watch,
 * never stored: the coordinates live in the request and nowhere else.
 */

/** Fixes older than this are refreshed once before sending. */
const MAX_FIX_AGE_MS = 5 * 60_000
const round5 = (n: number) => Math.round(n * 1e5) / 1e5

export type PermissionState = 'granted' | 'undetermined' | 'denied' | 'blocked'

export async function permissionState(): Promise<PermissionState> {
  try {
    const p = await Location.getForegroundPermissionsAsync()
    if (p.granted || p.status === 'granted') return 'granted'
    if (p.status === 'undetermined') return 'undetermined'
    return p.canAskAgain === false ? 'blocked' : 'denied'
  } catch {
    return 'denied'
  }
}

/** A GPS context from the device, or null when there is no usable fix. Does not ask for permission. */
export async function readGpsContext(): Promise<LocationContext | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({
      maxAge: MAX_FIX_AGE_MS,
      requiredAccuracy: 500,
    })
    const pos =
      last ??
      (await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }))
    if (!pos) return null
    const accuracy = Math.round(pos.coords.accuracy ?? 100)
    return {
      mode: 'gps',
      lat: round5(pos.coords.latitude),
      lng: round5(pos.coords.longitude),
      accuracyM: Math.min(100_000, Math.max(0, accuracy)),
      capturedAt: new Date(
        Math.min(pos.timestamp || Date.now(), Date.now()),
      ).toISOString(),
    }
  } catch {
    return null
  }
}

/** The area the user chose, as the `area` context. */
export function areaContext(): LocationContext | null {
  const slug = useAreaStore.getState().slug
  return slug ? { mode: 'area', areaSlug: slug } : null
}

/**
 * The context for a send, no prompts: device location when permission is
 * already granted, else the chosen area, else null (the screen then offers
 * "use my location", "choose an area" or "skip").
 */
export async function resolveLocationContext(): Promise<LocationContext | null> {
  if ((await permissionState()) === 'granted') {
    const gps = await readGpsContext()
    if (gps) return gps
  }
  return areaContext()
}

/** The one place the AI asks for permission: the user tapped "use my location". */
export async function requestDeviceLocation(): Promise<
  { ok: true; context: LocationContext } | { ok: false; blocked: boolean }
> {
  try {
    const p = await Location.requestForegroundPermissionsAsync()
    if (p.status !== 'granted')
      return { ok: false, blocked: p.canAskAgain === false }
  } catch {
    return { ok: false, blocked: false }
  }
  const context = await readGpsContext()
  return context ? { ok: true, context } : { ok: false, blocked: false }
}
