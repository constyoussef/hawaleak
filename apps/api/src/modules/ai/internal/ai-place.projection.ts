import { round1 } from '../../places/place-response'

/**
 * The projection of a public place into what the agent may see
 * (tool-contracts.md §8.1). The Prisma row and the public response are never
 * returned: every field is copied by name, so a new public or internal column
 * never reaches the AI service by accident.
 */

export const AI_PLACE_VIEW_FIELDS = [
  'id',
  'name',
  'nameAr',
  'category',
  'district',
  'address',
  'addressAr',
  'landmark',
  'landmarkAr',
  'lat',
  'lng',
  'phone',
  'whatsapp',
  'openStatus',
  'isOpen24Hours',
  'hasDelivery',
  'offerings',
  'coverImage',
  'locationStatus',
  'verifiedAt',
  'distanceKm',
  'match',
  'availability',
] as const

export const AI_PLACE_DETAIL_EXTRA_FIELDS = [
  'weeklyHours',
  'building',
  'floor',
  'unit',
  'entranceDescription',
  'entranceDescriptionAr',
  'acceptsCards',
] as const

/** Longest `offerings` text sent (free text from the owner, untrusted). */
export const OFFERINGS_MAX = 300

/** The public-place fields the projection reads (a subset of `PUBLIC_PLACE` rows). */
export interface PublicPlaceInput {
  id: string
  name: string
  nameAr?: string | null
  category: { slug: string; nameAr: string; nameEn: string }
  district?: string | null
  address?: string | null
  addressAr?: string | null
  landmark?: string | null
  landmarkAr?: string | null
  lat: number
  lng: number
  phone?: string | null
  whatsapp?: string | null
  openStatus?: { openNow: boolean; closesAt?: string; opensAt?: string } | null
  isOpen24Hours?: boolean
  hasDelivery?: boolean
  offerings?: string | null
  coverImage?: string | null
  location?: { status: string; verifiedAt?: Date | string | null } | null
  verifiedAt?: Date | string | null
  distanceKm?: number
  match?: 'name' | 'category' | 'offering' | 'district'
}

export interface AiPlaceView {
  id: string
  name: string
  nameAr: string | null
  category: { slug: string; nameAr: string; nameEn: string }
  district: string | null
  address: string | null
  addressAr: string | null
  landmark: string | null
  landmarkAr: string | null
  lat: number
  lng: number
  phone: string | null
  whatsapp: string | null
  openStatus: { openNow: boolean; closesAt?: string; opensAt?: string } | null
  isOpen24Hours: boolean
  hasDelivery: boolean
  offerings: string | null
  coverImage: string | null
  locationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'DISPUTED'
  verifiedAt: string | null
  distanceKm?: number
  match?: 'name' | 'category' | 'offering' | 'district'
  availability: 'unknown'
}

const iso = (d: Date | string | null | undefined) =>
  d == null ? null : d instanceof Date ? d.toISOString() : d

export function toAiPlaceView(p: PublicPlaceInput): AiPlaceView {
  const open = p.openStatus
  const view: AiPlaceView = {
    id: p.id,
    name: p.name,
    nameAr: p.nameAr ?? null,
    category: { slug: p.category.slug, nameAr: p.category.nameAr, nameEn: p.category.nameEn },
    district: p.district ?? null,
    address: p.address ?? null,
    addressAr: p.addressAr ?? null,
    landmark: p.landmark ?? null,
    landmarkAr: p.landmarkAr ?? null,
    lat: p.lat,
    lng: p.lng,
    phone: p.phone ?? null,
    whatsapp: p.whatsapp ?? null,
    openStatus: open
      ? {
          openNow: open.openNow,
          ...(open.closesAt !== undefined && { closesAt: open.closesAt }),
          ...(open.opensAt !== undefined && { opensAt: open.opensAt }),
        }
      : null,
    isOpen24Hours: p.isOpen24Hours ?? false,
    hasDelivery: p.hasDelivery ?? false,
    offerings: p.offerings ? p.offerings.slice(0, OFFERINGS_MAX) : null,
    coverImage: p.coverImage ?? null,
    locationStatus: (p.location?.status ?? 'UNVERIFIED') as AiPlaceView['locationStatus'],
    verifiedAt: iso(p.verifiedAt),
    // Straight-line km, one decimal, from NestJS only (ADR-050).
    ...(typeof p.distanceKm === 'number' && { distanceKm: round1(p.distanceKm) }),
    ...(p.match && { match: p.match }),
    // No table holds availability with a time (tool-contracts.md §10).
    availability: 'unknown',
  }
  return view
}

export interface PublicPlaceDetailInput extends PublicPlaceInput {
  acceptsCards?: boolean
  hours: { weekday: number; opensMin: number; closesMin: number }[]
  building?: {
    name: string | null
    nameAr: string | null
    street: string | null
    streetAr: string | null
    buildingNumber: string | null
    landmark: string | null
    landmarkAr: string | null
  } | null
  floor?: { level: number; label: string | null; labelAr: string | null } | null
  unit?: { label: string; kind: string } | null
  entrance?: { description: string | null; descriptionAr: string | null } | null
}

export interface AiPlaceDetail extends AiPlaceView {
  weeklyHours: { weekday: number; opensMin: number; closesMin: number }[]
  building: {
    name: string | null
    nameAr: string | null
    street: string | null
    streetAr: string | null
    buildingNumber: string | null
    landmark: string | null
    landmarkAr: string | null
  } | null
  floor: { level: number; label: string | null; labelAr: string | null } | null
  unit: { label: string; kind: string } | null
  entranceDescription: string | null
  entranceDescriptionAr: string | null
  acceptsCards: boolean
}

export function toAiPlaceDetail(p: PublicPlaceDetailInput): AiPlaceDetail {
  const b = p.building
  return {
    ...toAiPlaceView(p),
    weeklyHours: p.hours.map((h) => ({ weekday: h.weekday, opensMin: h.opensMin, closesMin: h.closesMin })),
    building: b
      ? {
          name: b.name,
          nameAr: b.nameAr,
          street: b.street,
          streetAr: b.streetAr,
          buildingNumber: b.buildingNumber,
          landmark: b.landmark,
          landmarkAr: b.landmarkAr,
        }
      : null,
    floor: p.floor ? { level: p.floor.level, label: p.floor.label, labelAr: p.floor.labelAr } : null,
    unit: p.unit ? { label: p.unit.label, kind: p.unit.kind } : null,
    entranceDescription: p.entrance?.description ?? null,
    entranceDescriptionAr: p.entrance?.descriptionAr ?? null,
    acceptsCards: p.acceptsCards ?? false,
  }
}
