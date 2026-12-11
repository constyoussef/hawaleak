import { Linking, Platform } from 'react-native'
import type { RiderTaskView } from '@hawaleak/types'

/** Directions go to the pickup before PICKED_UP and to the drop-off after. */
export function mapTarget(task: RiderTaskView): { lat: number; lng: number } {
  return task.status === 'PICKED_UP' || task.status === 'AT_DROPOFF'
    ? { lat: task.dropoff.lat, lng: task.dropoff.lng }
    : { lat: task.pickup.lat, lng: task.pickup.lng }
}

export function directionsUrl(
  target: { lat: number; lng: number },
  os: string = Platform.OS,
): string {
  const ll = `${target.lat},${target.lng}`
  return os === 'ios'
    ? `https://maps.apple.com/?daddr=${ll}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${ll}`
}

/** Hands off to the maps app; no location permission is involved. */
export async function openDirections(task: RiderTaskView): Promise<void> {
  await Linking.openURL(directionsUrl(mapTarget(task))).catch(() => undefined)
}

export async function callNumber(phone: string): Promise<void> {
  await Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(
    () => undefined,
  )
}
