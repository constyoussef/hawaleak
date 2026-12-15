import * as Location from 'expo-location'

export interface GpsFix {
  lat: number
  lng: number
  /** Metres; 0 when the device doesn't say. */
  accuracyM: number
}

/** One high-accuracy fix of where the collector stands; throws when location is denied or off. */
export async function currentFix(): Promise<GpsFix> {
  const perm = await Location.requestForegroundPermissionsAsync()
  if (perm.status !== 'granted') throw new Error('perm')
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest })
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy ?? 0 }
}

export const GPS_FAILED_MESSAGE = 'مقدرناش ناخد موقعك. اتأكد إن الـ GPS شغال واسمح للأبلكيشن بالموقع.'
