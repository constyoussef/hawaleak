import { PlaceType } from '@hawaleak/types'

/**
 * Display strings the client builds from API data (the server returns data
 * only). Arabic, following the app's current convention — mobile i18n is
 * not set up yet.
 */

/** 0.25 → "250 م", 1.24 → "1.2 كم". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} م`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} كم`
}

const CROWD_LABELS: Record<'LOW' | 'MODERATE' | 'HIGH', string> = {
  LOW: 'هادئ الآن',
  MODERATE: 'ازدحام متوسط',
  HIGH: 'مزدحم جداً',
}

export function crowdLabel(status: 'LOW' | 'MODERATE' | 'HIGH'): string {
  return CROWD_LABELS[status] ?? CROWD_LABELS.LOW
}

const TYPE_LABELS: Record<PlaceType, string> = {
  [PlaceType.RESTAURANT]: 'مطعم',
  [PlaceType.CAFE]: 'كافيه',
  [PlaceType.PHARMACY]: 'صيدلية',
  [PlaceType.CLINIC]: 'عيادة',
  [PlaceType.BARBERSHOP]: 'صالون',
  [PlaceType.GYM]: 'جيم',
}

export function placeTypeLabel(type: PlaceType): string {
  return TYPE_LABELS[type] ?? type
}

/** Arabic name when available, else the default name. */
export function displayName(place: { name: string; nameAr: string | null }): string {
  return place.nameAr || place.name
}
