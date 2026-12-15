import { Linking, Platform } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { displayName } from './format'
import { trackEvent } from './usage'

type DirectionsPlace = Pick<PublicPlace, 'lat' | 'lng' | 'name' | 'nameAr'> & {
  id?: string
  navigation?: Pick<NonNullable<PublicPlace['navigation']>, 'lat' | 'lng'> & { kind?: string }
}

/** Where directions point: the entrance (`navigation`) when the API sent one, else the place's own point (ADR-052). */
export function directionsTarget(place: DirectionsPlace): { lat: number; lng: number } {
  return place.navigation ? { lat: place.navigation.lat, lng: place.navigation.lng } : { lat: place.lat, lng: place.lng }
}

/** Open turn-by-turn directions to a place in the platform's maps app (counted when the place has an id). */
export async function openDirections(place: DirectionsPlace) {
  const { lat, lng } = directionsTarget(place)
  const label = encodeURIComponent(displayName(place))
  const url =
    Platform.OS === 'ios'
      ? `maps://?daddr=${lat},${lng}&q=${label}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${label})`
  await Linking.openURL(url).catch(() =>
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`),
  )
  // Counted for the place that has an id, once a maps link actually opened.
  if (place.id) trackEvent('DIRECTIONS', { placeId: place.id })
}
