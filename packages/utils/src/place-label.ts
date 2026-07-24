import { PlaceType } from "@hawaleak/types"

const placeTypeLabels: Record<PlaceType, { en: string; ar: string }> = {
  [PlaceType.RESTAURANT]: { en: "Restaurant", ar: "مطعم" },
  [PlaceType.CAFE]: { en: "Cafe", ar: "مقهى" },
  [PlaceType.PHARMACY]: { en: "Pharmacy", ar: "صيدلية" },
  [PlaceType.BARBERSHOP]: { en: "Barbershop", ar: "صالون حلاقة" },
  [PlaceType.SUPERMARKET]: { en: "Supermarket", ar: "سوبرماركت" },
}

export function getPlaceTypeLabel(type: PlaceType, locale: "en" | "ar" = "en"): string {
  return placeTypeLabels[type]?.[locale] ?? type
}
