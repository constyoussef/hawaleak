import type { PlaceCardItem, UserPart } from '@/lib/ai/types'

export const card = (
  placeId: string,
  over: Partial<PlaceCardItem> = {},
): PlaceCardItem => ({
  placeId,
  name: `Place ${placeId}`,
  nameAr: null,
  categorySlug: 'pharmacy',
  lat: 30.7,
  lng: 31.7,
  distanceKm: 0.5,
  distanceKind: 'straight_line',
  openNow: true,
  closesAt: null,
  opensAt: null,
  phone: '01000000000',
  whatsapp: null,
  matchReason: 'category',
  matchedOffering: null,
  availability: 'unknown',
  availabilityCheckedAt: null,
  confidence: 'high',
  ...over,
})

let n = 0
export const part = (type: string, ordinal: number, payload: object): UserPart =>
  ({
    partId: `p${++n}`,
    messageId: 'm',
    ordinal,
    type,
    schemaVersion: 1,
    payload,
    createdAt: '',
  }) as unknown as UserPart

export const proposal = (action: string, placeId: string) => ({
  action,
  placeId,
  labelKey: `ai.action.${action}`,
})
