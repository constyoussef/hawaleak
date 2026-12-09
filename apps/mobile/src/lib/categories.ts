import type {
  AttributeDefinition,
  Category,
  PlaceAttributes,
  PlaceCategory,
  PlaceType,
} from '@hawaleak/types'
import { BUILTIN_CATEGORIES } from './builtinCategories'

/**
 * Categories are data (M1.2, ADR-026): names, icons, colours and fields come
 * from GET /categories (see useCategories). This module holds the pure
 * helpers; nothing here may assume the six built-in types are the only ones.
 */

export { BUILTIN_CATEGORIES }

/** What a place's category looks like when we know nothing about it. */
export const UNKNOWN_CATEGORY: PlaceCategory = {
  id: '',
  slug: '',
  nameAr: 'مكان',
  nameEn: 'Place',
  pluralAr: 'أماكن',
  pluralEn: 'Places',
  icon: 'ellipse-outline',
  colorKey: 'teal',
  supportsDoctors: false,
}

const builtinByType = (type: PlaceType | null | undefined) =>
  type ? BUILTIN_CATEGORIES.find((c) => c.legacyType === type) : undefined

/** A built-in category by its legacy type (doctor screens, old deep links). */
export function builtinCategory(type: PlaceType): Category {
  return builtinByType(type) ?? BUILTIN_CATEGORIES[0]
}

/**
 * The category to draw a place with. Every API response carries `category`;
 * older cached responses may not, so fall back to the legacy type.
 */
export function placeCategory(place: {
  category?: PlaceCategory | null
  type?: PlaceType | null
}): PlaceCategory {
  return place.category ?? builtinByType(place.type) ?? UNKNOWN_CATEGORY
}

/**
 * A category by slug, or by an old `PHARMACY`-style type (links from before
 * M1.2 used the type).
 */
export function findCategory(categories: Category[], ref: string | undefined): Category | undefined {
  if (!ref) return undefined
  return (
    categories.find((c) => c.slug === ref) ??
    categories.find((c) => c.legacyType === ref)
  )
}

/** Categories with places in the area, in admin order. */
export function visibleCategories(
  categories: Category[],
  area: { types?: { type: PlaceType; count: number }[]; categories?: { slug: string; count: number }[] } | undefined,
): Category[] {
  const present = new Set<string>()
  if (area?.categories) {
    for (const c of area.categories) if (c.count > 0) present.add(c.slug)
  } else {
    // An API from before M1.2 only reports built-in types.
    for (const t of area?.types ?? []) {
      const slug = builtinByType(t.type)?.slug
      if (t.count > 0 && slug) present.add(slug)
    }
  }
  return [...categories].sort((a, b) => a.sort - b.sort).filter((c) => present.has(c.slug))
}

/** The definitions of a place's category (empty when the category is unknown). */
export function definitionsFor(categories: Category[], categoryId: string | undefined): AttributeDefinition[] {
  return categories.find((c) => c.id === categoryId)?.attributes ?? []
}

/**
 * Public, readable values of a place's attributes, in definition order:
 * "قياس ضغط الدم" for a true BOOL, the option label for choices, "label: n
 * unit" for numbers and text. A stored value that isn't an option (old free
 * text, or an option since removed) is hidden from the public.
 */
export function attributeChips(
  definitions: AttributeDefinition[],
  attributes: PlaceAttributes | null | undefined,
  { onlyCard = false }: { onlyCard?: boolean } = {},
): string[] {
  const values = attributes ?? {}
  const out: string[] = []
  for (const def of [...definitions].sort((a, b) => a.sort - b.sort)) {
    if (onlyCard && !def.showOnCard) continue
    const v = values[def.key]
    if (v === undefined || v === null) continue
    switch (def.type) {
      case 'BOOL':
        if (v === true) out.push(def.labelAr)
        break
      case 'CHOICE': {
        const option = def.options.find((o) => o.value === v)
        if (option) out.push(option.labelAr)
        break
      }
      case 'MULTI_CHOICE':
        if (Array.isArray(v)) {
          for (const item of v) {
            const option = def.options.find((o) => o.value === item)
            if (option) out.push(option.labelAr)
          }
        }
        break
      case 'NUMBER':
        if (typeof v === 'number') out.push(`${def.labelAr}: ${v}${def.unit ? ` ${def.unit}` : ''}`)
        break
      case 'TEXT':
        if (typeof v === 'string' && v.trim()) out.push(`${def.labelAr}: ${v.trim()}`)
        break
    }
  }
  return out
}

/** One chip per yes/no field, one per option of a choice field. */
export type AttrChip = { id: string; key: string; value: string; label: string }

export function attributeFilterChips(definitions: AttributeDefinition[]): AttrChip[] {
  return [...definitions]
    .filter((d) => d.filterable)
    .sort((a, b) => a.sort - b.sort)
    .flatMap((d) =>
      d.type === 'BOOL'
        ? [{ id: d.key, key: d.key, value: 'true', label: d.labelAr }]
        : d.type === 'CHOICE' || d.type === 'MULTI_CHOICE'
          ? d.options.map((o) => ({ id: `${d.key}:${o.value}`, key: d.key, value: o.value, label: o.labelAr }))
          : [],
    )
}
