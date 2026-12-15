/**
 * Coordinates typed by staff. Arabic-Indic digits (٠-٩) and the Arabic
 * decimal and thousands marks are accepted and turned into plain numbers.
 */

/** Arabic digits and marks as plain ASCII. */
export const asciiNumber = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, "")
    .trim()

/** A number from typed text, or NaN when blank or not a number. */
export const parseNumber = (text: string) => {
  const ascii = asciiNumber(text)
  return ascii === "" ? NaN : Number(ascii)
}

/** "30.7283, 31.797" pasted from a map app: both numbers at once. */
export function splitPoint(text: string): { lat: string; lng: string } | null {
  const m = asciiNumber(text).match(/^(-?\d+(?:\.\d+)?)\s*[,،\s]\s*(-?\d+(?:\.\d+)?)$/)
  return m ? { lat: m[1], lng: m[2] } : null
}

export interface Point {
  lat: number
  lng: number
}

/** A valid point from the two typed texts, else null. */
export function parsePoint(lat: string, lng: string): Point | null {
  const a = parseNumber(lat)
  const b = parseNumber(lng)
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null
}
