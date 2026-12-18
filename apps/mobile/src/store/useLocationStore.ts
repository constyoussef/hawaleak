import * as Location from 'expo-location'
import { create } from 'zustand'

export type LatLng = { lat: number; lng: number }
export type LocationStatus = 'granted' | 'undetermined' | 'denied'

interface LocationState {
  location: LatLng | null
  /** False until the permission has been read (and the position fetched when granted). */
  resolved: boolean
  status: LocationStatus
  /** False once the system will not show its prompt again (the user must use Settings). */
  canAskAgain: boolean
  /** First use: read the permission, never prompt. Runs once per app run. */
  init: () => Promise<void>
  /** Ask the system (from a user action) and fetch the position when granted. */
  request: () => Promise<void>
}

let started = false

type Permission = { status: string; canAskAgain?: boolean }

const toStatus = (p: Permission): LocationStatus =>
  p.status === 'granted' ? 'granted' : p.status === 'denied' ? 'denied' : 'undetermined'

/** A cached fix is only used when recent: an old one can be from another city. */
async function fetchPosition(): Promise<LatLng | null> {
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }))
  return pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : null
}

/**
 * The device position, shared app-wide so one grant updates every screen.
 * Not persisted: every launch re-reads the permission.
 */
export const useLocationStore = create<LocationState>()((set, get) => {
  const apply = async (p: Permission) => {
    const status = toStatus(p)
    set({ status, canAskAgain: p.canAskAgain ?? status !== 'denied' })
    if (status !== 'granted') return
    try {
      const location = await fetchPosition()
      if (location) set({ location })
    } catch {
      // Disabled or unavailable: stay null.
    }
  }
  return {
    location: null,
    resolved: false,
    status: 'undetermined',
    canAskAgain: true,
    init: async () => {
      if (started) return
      started = true
      try {
        await apply(await Location.getForegroundPermissionsAsync())
      } catch {
        // Stay null.
      } finally {
        set({ resolved: true })
      }
    },
    request: async () => {
      try {
        await apply(await Location.requestForegroundPermissionsAsync())
      } catch {
        // Stay as is.
      } finally {
        if (!get().resolved) set({ resolved: true })
      }
    },
  }
})

/** Test helper: forget the once-per-run guard. */
export function resetLocationStore() {
  started = false
  useLocationStore.setState({
    location: null,
    resolved: false,
    status: 'undetermined',
    canAskAgain: true,
  })
}
