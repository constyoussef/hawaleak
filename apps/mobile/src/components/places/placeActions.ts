import type { PublicPlace } from '@hawaleak/types'

export type PlaceActionKey = 'call' | 'whatsapp' | 'directions'

/**
 * The actions a place really supports, in display order. The first one is the
 * primary (call, else WhatsApp, else directions). WhatsApp falls back to the
 * phone number; directions need a point on the map.
 */
export function supportedActions(
  place: Pick<PublicPlace, 'phone' | 'whatsapp' | 'lat' | 'lng'>,
): PlaceActionKey[] {
  const actions: PlaceActionKey[] = []
  if (place.phone) actions.push('call')
  if (place.whatsapp || place.phone) actions.push('whatsapp')
  if (Number.isFinite(place.lat) && Number.isFinite(place.lng)) actions.push('directions')
  return actions
}
