import { Coffee, Dumbbell, Pill, Scissors, Stethoscope, UtensilsCrossed, type LucideIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { PlaceType } from "@hawaleak/types"
import { cn } from "@hawaleak/utils"

/**
 * Same category colours as the app (CATEGORY_COLOR in apps/mobile/src/theme/tokens.ts).
 * `fg` is an icon colour (3:1), not a text colour: some miss 4.5:1 on their soft
 * tint, so labels use ink and only the glyph takes `fg`.
 */
export const PLACE_TYPE_META: Record<PlaceType, { icon: LucideIcon; bg: string; fg: string }> = {
  [PlaceType.PHARMACY]: { icon: Pill, bg: "bg-cat-teal-soft", fg: "text-cat-teal" },
  [PlaceType.CLINIC]: { icon: Stethoscope, bg: "bg-cat-indigo-soft", fg: "text-cat-indigo" },
  [PlaceType.RESTAURANT]: { icon: UtensilsCrossed, bg: "bg-cat-orange-soft", fg: "text-cat-orange" },
  [PlaceType.CAFE]: { icon: Coffee, bg: "bg-cat-brown-soft", fg: "text-cat-brown" },
  [PlaceType.BARBERSHOP]: { icon: Scissors, bg: "bg-cat-violet-soft", fg: "text-cat-violet" },
  [PlaceType.GYM]: { icon: Dumbbell, bg: "bg-cat-olive-soft", fg: "text-cat-olive" },
}

const isPlaceType = (type: string): type is PlaceType => type in PLACE_TYPE_META

/** Tinted rounded square with the type's glyph (decorative). */
export function PlaceTypeIcon({ type, className }: { type: PlaceType; className?: string }) {
  const { icon: Icon, bg, fg } = PLACE_TYPE_META[type]
  return (
    <span aria-hidden className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-sm [&_svg]:size-5", bg, fg, className)}>
      <Icon />
    </span>
  )
}

export const PlaceTypeBadge: React.FC<{ type: string }> = ({ type }) => {
  const t = useTranslations("placeTypes")
  if (!isPlaceType(type)) return null
  const { icon: Icon, bg, fg } = PLACE_TYPE_META[type]
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-semibold text-ink", bg)}>
      <Icon className={cn("size-3.5", fg)} aria-hidden />
      {t(type)}
    </span>
  )
}
