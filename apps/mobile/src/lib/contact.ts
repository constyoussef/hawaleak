import { Linking } from 'react-native'

const digitsOnly = (phone: string) => phone.replace(/[^\d]/g, '')

/** "tel:" link; keeps a leading + for international numbers. */
export function telUrl(phone: string): string {
  const trimmed = phone.trim()
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${digitsOnly(trimmed)}`
}

/**
 * wa.me link. Egyptian mobiles: "01xxxxxxxxx" → "201xxxxxxxxx"; numbers that
 * already start with 20 (or +20 / 0020) are kept.
 */
export function whatsappUrl(phone: string): string {
  let d = digitsOnly(phone)
  if (d.startsWith('00')) d = d.slice(2)
  else if (d.startsWith('0')) d = `20${d.slice(1)}`
  return `https://wa.me/${d}`
}

export function callPlace(phone: string) {
  return Linking.openURL(telUrl(phone))
}

export function whatsappPlace(phone: string) {
  return Linking.openURL(whatsappUrl(phone))
}
