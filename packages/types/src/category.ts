import type { PlaceType } from "./place"

/**
 * Categories as data (M1.2, ADR-026). The six built-ins carry `legacyType`;
 * categories added in the admin don't.
 */

export type AttributeType = "BOOL" | "CHOICE" | "MULTI_CHOICE" | "NUMBER" | "TEXT"

/** A category attribute value: BOOL, NUMBER, TEXT/CHOICE (string), MULTI_CHOICE (string[]). */
export type AttributeValue = boolean | number | string | string[]

/** Values by attribute key. A stored CHOICE value may be legacy free text that isn't an option. */
export type PlaceAttributes = Record<string, AttributeValue>

/** The fixed category tint set (`cat-*` tokens). */
export type CategoryColorKey = "teal" | "blue" | "orange" | "brown" | "violet" | "olive" | "indigo" | "cyan"

export interface AttributeOption {
  /** Stable latin value stored on places and used in `attr.<key>=<value>` filters. */
  value: string
  labelAr: string
  labelEn: string
  /** Search synonyms. */
  keywords: string[]
}

export interface AttributeDefinition {
  key: string
  type: AttributeType
  labelAr: string
  labelEn: string
  /** CHOICE / MULTI_CHOICE only. */
  options: AttributeOption[]
  unit: string | null
  filterable: boolean
  showOnCard: boolean
  sort: number
}

/** GET /categories: active categories with their active definitions. */
export interface Category {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  pluralAr: string
  pluralEn: string
  /** Ionicons glyph name. */
  icon: string
  colorKey: CategoryColorKey
  sort: number
  supportsDoctors: boolean
  keywords: string[]
  legacyType: PlaceType | null
  attributes: AttributeDefinition[]
}

/** The category summary every place response carries. */
export interface PlaceCategory {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  pluralAr: string
  pluralEn: string
  icon: string
  colorKey: CategoryColorKey
  supportsDoctors: boolean
}

/** GET /categories/all (ADMIN): inactive included, with internal fields and counts. */
export interface AdminAttributeDefinition extends AttributeDefinition {
  id: string
  categoryId: string
  active: boolean
}

export interface AdminCategory extends Omit<Category, "attributes"> {
  active: boolean
  placeCount: number
  attributes: AdminAttributeDefinition[]
}

/**
 * Header a client sends when it can show places from categories without a
 * legacy `type`. Without it, place lists leave those places out so installed
 * apps (which index by `type`) keep working.
 */
export const CLIENT_SUPPORTS_HEADER = "X-Client-Supports"
export const SUPPORTS_CATEGORIES = "categories"
