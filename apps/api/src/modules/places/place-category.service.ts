import { BadRequestException, Injectable } from '@nestjs/common'
import { PlaceType, Prisma } from '@prisma/client'
import {
  CategoriesService,
  type CategoryWithAttributes,
} from '../categories/categories.service'
import {
  LEGACY_COLUMNS,
  attributesFromLegacy,
  legacyColumnsFrom,
  mergeAttributes,
  optionsOf,
  validateAttributes,
  type AttributeValue,
} from '../categories/attributes'

/** `attr.<key>=<value>` browse filters, from the raw query string. */
export type AttributeFilters = Record<string, string>

/**
 * How places meet categories (M1.2, ADR-026): which category a query or a
 * write means, the attribute columns a write stores, and `attr.*` filters.
 */
@Injectable()
export class PlaceCategoryService {
  constructor(private readonly categories: CategoriesService) {}

  /**
   * Category filter from `category` (slug) or legacy `type`. undefined = no
   * filter; null = nothing can match (unknown slug or type).
   */
  async filter(q: {
    category?: string
    type?: string
  }): Promise<string | null | undefined> {
    if (q.category)
      return (await this.categories.bySlug(q.category))?.id ?? null
    if (q.type) {
      if (!(q.type in PlaceType)) return null
      return (
        (await this.categories.byLegacyType(q.type as PlaceType))?.id ?? null
      )
    }
    return undefined
  }

  /**
   * The category a write targets: `categoryId`, else the legacy `type`, else
   * (updates) the current one.
   */
  async forWrite(
    dto: { categoryId?: string; type?: string },
    currentId?: string,
  ): Promise<CategoryWithAttributes> {
    if (dto.categoryId) return this.categories.byId(dto.categoryId)
    if (dto.type) {
      if (!(dto.type in PlaceType))
        throw new BadRequestException(`Unknown place type "${dto.type}"`)
      const legacy = await this.categories.byLegacyType(dto.type as PlaceType)
      if (!legacy)
        throw new BadRequestException(`No category for type "${dto.type}"`)
      return legacy
    }
    if (currentId) return this.categories.byId(currentId)
    throw new BadRequestException('categoryId (or type) is required')
  }

  /**
   * Category + attribute columns for a write. Legacy type-specific fields in
   * the body are mapped onto attributes (compat), explicit `attributes` are
   * validated against the category's active definitions, and for the six
   * built-in categories the legacy columns are rewritten from the result so
   * installed apps keep reading them.
   */
  data(
    category: CategoryWithAttributes,
    body: Record<string, unknown>,
    current: Record<string, AttributeValue>,
  ) {
    const changes = {
      ...attributesFromLegacy(category.legacyType, body),
      ...validateAttributes(category.attributes, body.attributes),
    }
    const attributes = mergeAttributes(current, changes)
    return {
      categoryId: category.id,
      type: category.legacyType,
      attributes: attributes as Prisma.InputJsonValue,
      ...legacyColumnsFrom(category.legacyType, attributes),
    }
  }

  /**
   * `attr.<key>=<value>` filters (M1.2). They need a category (the keys are
   * per category) and only its active, filterable definitions: BOOL takes
   * true/false, CHOICE an option value, MULTI_CHOICE an option value the
   * place's list must contain.
   */
  async attributeWhere(
    categoryId: string | undefined,
    filters: AttributeFilters,
  ): Promise<Prisma.PlaceWhereInput[]> {
    const entries = Object.entries(filters)
    if (entries.length === 0) return []
    if (!categoryId)
      throw new BadRequestException('Attribute filters need a category')
    const category = await this.categories.byId(categoryId)
    return entries.map(([key, raw]) => {
      const def = category.attributes.find(
        (d) => d.key === key && d.active && d.filterable,
      )
      if (!def) throw new BadRequestException(`Cannot filter by "${key}"`)
      if (def.type === 'BOOL') {
        if (raw !== 'true' && raw !== 'false')
          throw new BadRequestException(`"${key}" takes true or false`)
        return { attributes: { path: [key], equals: raw === 'true' } }
      }
      if (!optionsOf(def).some((o) => o.value === raw))
        throw new BadRequestException(`"${raw}" is not an option of "${key}"`)
      if (def.type === 'CHOICE')
        return { attributes: { path: [key], equals: raw } }
      if (def.type === 'MULTI_CHOICE')
        return { attributes: { path: [key], array_contains: [raw] } }
      throw new BadRequestException(`Cannot filter by "${key}"`)
    })
  }
}

/** Drop legacy type-specific columns: they're written only from attributes. */
export function stripLegacy<T extends Record<string, unknown>>(
  fields: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([k]) => !LEGACY_COLUMNS.has(k)),
  ) as Partial<T>
}
