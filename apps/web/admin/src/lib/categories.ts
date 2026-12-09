import "server-only"
import { PlaceType, type AdminCategory, type Category } from "@hawaleak/types"
import { apiFetch } from "./api"

/** Active categories with their active attribute definitions (place forms, filters). */
export function getCategories() {
  return apiFetch<Category[]>("/categories")
}

/** Every category and definition, inactive included, with place counts (ADMIN). */
export function getAllCategories() {
  return apiFetch<AdminCategory[]>("/categories/all")
}

/**
 * The category a `?category=` (slug) or old `?type=` link points at.
 * Old links and bookmarks used the legacy type.
 */
export function findCategory<T extends Pick<Category, "slug" | "legacyType">>(
  categories: T[],
  ref: { category?: string; type?: string },
): T | undefined {
  if (ref.category) return categories.find((c) => c.slug === ref.category)
  if (ref.type && ref.type in PlaceType) return categories.find((c) => c.legacyType === ref.type)
  return undefined
}
