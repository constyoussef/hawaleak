import { Coffee, Dumbbell, Pill, Scissors, Stethoscope, UtensilsCrossed, type LucideIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { PlaceType } from "@hawaleak/types"
import { cn } from "@hawaleak/utils"

/** Same category colours as the app (CATEGORY_COLOR in apps/mobile/src/theme/tokens.ts). */
export const PLACE_TYPE_META: Record<PlaceType, { icon: LucideIcon; tint: string }> = {
  [PlaceType.PHARMACY]: { icon: Pill, tint: "bg-cat-teal-soft text-cat-teal" },
  [PlaceType.CLINIC]: { icon: Stethoscope, tint: "bg-cat-indigo-soft text-cat-indigo" },
  [PlaceType.RESTAURANT]: { icon: UtensilsCrossed, tint: "bg-cat-orange-soft text-cat-orange" },
  [PlaceType.CAFE]: { icon: Coffee, tint: "bg-cat-brown-soft text-cat-brown" },
  [PlaceType.BARBERSHOP]: { icon: Scissors, tint: "bg-cat-violet-soft text-cat-violet" },
  [PlaceType.GYM]: { icon: Dumbbell, tint: "bg-cat-olive-soft text-cat-olive" },
}

const isPlaceType = (type: string): type is PlaceType => type in PLACE_TYPE_META

/** Tinted rounded square with the type's glyph (decorative). */
export function PlaceTypeIcon({ type, className }: { type: PlaceType; className?: string }) {
  const { icon: Icon, tint } = PLACE_TYPE_META[type]
  return (
    <span aria-hidden className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-sm [&_svg]:size-5", tint, className)}>
      <Icon />
    </span>
  )
}

export const PlaceTypeBadge: React.FC<{ type: string }> = ({ type }) => {
  const t = useTranslations("placeTypes")
  if (!isPlaceType(type)) return null
  const { icon: Icon, tint } = PLACE_TYPE_META[type]
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-semibold", tint)}>
      <Icon className="size-3.5" aria-hidden />
      {t(type)}
    </span>
  )
}
