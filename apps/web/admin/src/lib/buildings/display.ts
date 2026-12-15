/** How a building is named and addressed in lists and pickers. No framework imports: tested with node. */
export interface NamedBuilding {
  name?: string | null
  nameAr?: string | null
  street?: string | null
  streetAr?: string | null
  buildingNumber?: string | null
  landmark?: string | null
  landmarkAr?: string | null
}

const pick = (locale: string, en?: string | null, ar?: string | null) =>
  ((locale === "ar" ? ar : en) || (locale === "ar" ? en : ar) || "").trim()

/** "street number" in the locale, or "". */
export function streetLine(b: NamedBuilding, locale: string): string {
  return [pick(locale, b.street, b.streetAr), (b.buildingNumber ?? "").trim()].filter(Boolean).join(" ")
}

export const landmarkLine = (b: NamedBuilding, locale: string) => pick(locale, b.landmark, b.landmarkAr)

/** Name, else "street number", else the landmark, else `fallback`. */
export function buildingTitle(b: NamedBuilding, locale: string, fallback: string): string {
  return pick(locale, b.name, b.nameAr) || streetLine(b, locale) || landmarkLine(b, locale) || fallback
}

/**
 * The API needs the building to be findable by someone: a name, a street
 * with its number, or a landmark. This is only a hint before sending; the
 * API decides.
 */
export function hasIdentity(f: {
  name?: string
  nameAr?: string
  street?: string
  streetAr?: string
  buildingNumber?: string
  landmark?: string
  landmarkAr?: string
}): boolean {
  const has = (v?: string) => (v ?? "").trim() !== ""
  return has(f.name) || has(f.nameAr) || ((has(f.street) || has(f.streetAr)) && has(f.buildingNumber)) || has(f.landmark) || has(f.landmarkAr)
}
