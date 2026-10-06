import { Linking, Platform } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { displayName } from './format'

/** Open turn-by-turn directions to a place in the platform's maps app. */
export function openDirections(place: Pick<PublicPlace, 'lat' | 'lng' | 'name' | 'nameAr'>) {
  const { lat, lng } = place
  const label = encodeURIComponent(displayName(place))
  const url =
    Platform.OS === 'ios'
      ? `maps://?daddr=${lat},${lng}&q=${label}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${label})`
  return Linking.openURL(url).catch(() =>
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`),
  )
}
