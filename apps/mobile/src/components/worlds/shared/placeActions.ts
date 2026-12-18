import type { PublicPlace } from '@hawaleak/types'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'

export type RowActionKind = 'call' | 'whatsapp' | 'directions'

/** Run one place action (each helper counts its own event). */
export function runPlaceAction(kind: RowActionKind, place: PublicPlace) {
  if (kind === 'call' && place.phone) return callPlace(place.phone, place.id)
  if (kind === 'whatsapp' && place.whatsapp) return whatsappPlace(place.whatsapp, place.id)
  return openDirections(place)
}
