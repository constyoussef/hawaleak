import { PlaceType } from '@hawaleak/types'
import { CATEGORY_COLOR, type CategoryKey } from '@/theme'
import type { Ionicons } from '@expo/vector-icons'

type Meta = { label: string; icon: keyof typeof Ionicons.glyphMap }

/** Home/search tile order; labels are the Arabic plurals. */
export const CATEGORY_ORDER = [
  PlaceType.PHARMACY,
  PlaceType.RESTAURANT,
  PlaceType.CLINIC,
  PlaceType.CAFE,
  PlaceType.BARBERSHOP,
  PlaceType.GYM,
] as const

export const CATEGORY_META: Record<PlaceType, Meta> = {
  [PlaceType.PHARMACY]: { label: 'صيدليات', icon: 'medkit' },
  [PlaceType.RESTAURANT]: { label: 'مطاعم', icon: 'restaurant' },
  [PlaceType.CLINIC]: { label: 'عيادات', icon: 'medical' },
  [PlaceType.CAFE]: { label: 'كافيهات', icon: 'cafe' },
  [PlaceType.BARBERSHOP]: { label: 'حلاقين', icon: 'cut' },
  [PlaceType.GYM]: { label: 'جيم', icon: 'barbell' },
}

export const categoryKey = (type: PlaceType): CategoryKey => type as unknown as CategoryKey

/** Types with at least one place in the area, in tile order. */
export function visibleCategories(types: { type: PlaceType; count: number }[] | undefined): PlaceType[] {
  const present = new Set((types ?? []).filter((t) => t.count > 0).map((t) => t.type))
  return CATEGORY_ORDER.filter((t) => present.has(t))
}

export function isPlaceType(v: unknown): v is PlaceType {
  return typeof v === 'string' && (Object.values(PlaceType) as string[]).includes(v)
}

/** The `colorKey` (teal, indigo…) that tints this type's `CategoryIcon`. */
export const categoryColorKey = (type: PlaceType) => CATEGORY_COLOR[categoryKey(type)]
