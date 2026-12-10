import { gps } from 'exifr'
import { haversineKm } from '../places/geo'

/** A distance over this many metres is shown to the officer as a warning. */
export const CLAIM_DISTANCE_WARN_M = 150

export type ClaimWarning = 'gps-far' | 'exif-far' | 'exif-missing' | 'disagree'

type Point = { lat: number; lng: number }

export interface ClaimDistances {
  /** Where the app says the photo was taken, to the branch. */
  gpsM: number | null
  /** Where the file's EXIF says it was taken, to the branch. */
  exifM: number | null
  /** Between those two points. */
  disagreeM: number | null
}

const metres = (a: Point, b: Point) =>
  Math.round(haversineKm(a.lat, a.lng, b.lat, b.lng) * 1000)

const point = (lat?: number | null, lng?: number | null): Point | null =>
  typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null

/** Distances in whole metres; null where an input is missing. */
export function claimDistances(
  evidence: {
    photoLat?: number | null
    photoLng?: number | null
    exifLat?: number | null
    exifLng?: number | null
  },
  place: Point,
): ClaimDistances {
  const gpsPoint = point(evidence.photoLat, evidence.photoLng)
  const exifPoint = point(evidence.exifLat, evidence.exifLng)
  return {
    gpsM: gpsPoint ? metres(gpsPoint, place) : null,
    exifM: exifPoint ? metres(exifPoint, place) : null,
    disagreeM: gpsPoint && exifPoint ? metres(gpsPoint, exifPoint) : null,
  }
}

/**
 * What the officer should look at twice. Strictly over the threshold warns.
 * The server never accepts or rejects a claim by distance: both points can
 * be faked, so these only inform the human decision (P2.7).
 */
export function claimWarnings(d: ClaimDistances): ClaimWarning[] {
  const out: ClaimWarning[] = []
  if (d.gpsM !== null && d.gpsM > CLAIM_DISTANCE_WARN_M) out.push('gps-far')
  if (d.exifM === null) out.push('exif-missing')
  else if (d.exifM > CLAIM_DISTANCE_WARN_M) out.push('exif-far')
  if (d.disagreeM !== null && d.disagreeM > CLAIM_DISTANCE_WARN_M) out.push('disagree')
  return out
}

/**
 * GPS from a JPEG's EXIF. Never throws: a photo with no EXIF, with a
 * stripped one, or a corrupt file is simply "no GPS" (the officer sees
 * the exif-missing warning).
 */
export async function readExifGps(buffer: Buffer): Promise<Point | null> {
  try {
    const g = await gps(buffer)
    if (
      !g ||
      typeof g.latitude !== 'number' ||
      typeof g.longitude !== 'number' ||
      !Number.isFinite(g.latitude) ||
      !Number.isFinite(g.longitude)
    )
      return null
    return { lat: g.latitude, lng: g.longitude }
  } catch {
    return null
  }
}
