import { useLocale } from "next-intl"
import type { PlaceCategory } from "@hawaleak/types"
import { cn } from "@hawaleak/utils"
import { CATEGORY_ICONS, FALLBACK_ICON, tintFor } from "./visuals"

type CategoryLook = Pick<PlaceCategory, "icon" | "colorKey">
type CategoryNames = Pick<PlaceCategory, "nameAr" | "nameEn">

/** The category's name in the UI language. */
export function useCategoryName() {
  const locale = useLocale()
  return (c: CategoryNames) => (locale === "ar" ? c.nameAr : c.nameEn)
}

/** Tinted rounded square with the category's glyph (decorative). */
export function CategoryIcon({ category, className }: { category: CategoryLook; className?: string }) {
  const Icon = CATEGORY_ICONS[category.icon] ?? FALLBACK_ICON
  const tint = tintFor(category.colorKey)
  return (
    <span
      aria-hidden
      className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-sm [&_svg]:size-5", tint.bg, tint.fg, className)}
    >
      <Icon />
    </span>
  )
}

/** Pill with the category's glyph and name. Label in ink: `cat-*` colours are icon colours (3:1). */
export function CategoryBadge({ category }: { category: (CategoryLook & CategoryNames) | null | undefined }) {
  const name = useCategoryName()
  if (!category) return null
  const Icon = CATEGORY_ICONS[category.icon] ?? FALLBACK_ICON
  const tint = tintFor(category.colorKey)
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-semibold text-ink", tint.bg)}>
      <Icon className={cn("size-3.5", tint.fg)} aria-hidden />
      {name(category)}
    </span>
  )
}
