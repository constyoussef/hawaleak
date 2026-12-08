import { NativeModules } from 'react-native'

type MapboxModule = typeof import('@rnmapbox/maps')

const TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN

/** Only a real public token (`pk.…`); a placeholder would draw a blank map. */
export const isPublicToken = (token: string | undefined): token is string =>
  typeof token === 'string' && /^pk\.[\w-]+\.[\w-]+$/.test(token)

let loaded: MapboxModule | null | undefined

/**
 * The Mapbox SDK, or null when the map can't run: no public token in the
 * bundle (a missing or placeholder value), or a native build without the module (its import throws there).
 * Callers fall back to a plain list.
 */
export function loadMapbox(): MapboxModule | null {
  if (loaded !== undefined) return loaded
  loaded = null
  if (!isPublicToken(TOKEN) || NativeModules.RNMBXModule == null) return loaded
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@rnmapbox/maps') as MapboxModule
    void mod.default.setAccessToken(TOKEN)
    loaded = mod
  } catch {
    loaded = null
  }
  return loaded
}

/** Mapbox's own v11 light and dark styles, picked by the app's scheme. */
export const MAP_STYLE = {
  light: 'mapbox://styles/mapbox/light-v11',
  dark: 'mapbox://styles/mapbox/dark-v11',
} as const
