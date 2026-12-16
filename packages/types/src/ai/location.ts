export type AiLocationMode = 'gps' | 'area' | 'none'

/** The location the app may send with a message (location-and-search.md section 2). */
export interface AiGpsLocation {
  mode: 'gps'
  lat: number
  lng: number
  /** Metres, from the device fix. 0 to 100000. */
  accuracyM: number
  /** ISO-8601 UTC. At most 10 minutes old. */
  capturedAt: string
}
export interface AiAreaLocation {
  mode: 'area'
  areaSlug: string
}
export interface AiNoLocation {
  mode: 'none'
}
export type AiLocationContext = AiGpsLocation | AiAreaLocation | AiNoLocation
