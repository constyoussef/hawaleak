import { useTranslations } from "next-intl"
import { PlaceType } from "@hawaleak/types"

export const PLACE_TYPE_ICONS: Record<PlaceType, string> = {
  [PlaceType.RESTAURANT]: "🍽️",
  [PlaceType.CAFE]: "☕",
  [PlaceType.PHARMACY]: "💊",
  [PlaceType.CLINIC]: "🏥",
  [PlaceType.BARBERSHOP]: "✂️",
  [PlaceType.GYM]: "💪",
}

const STYLES: Record<PlaceType, string> = {
  [PlaceType.RESTAURANT]: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  [PlaceType.CAFE]: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  [PlaceType.PHARMACY]: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
  [PlaceType.CLINIC]: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  [PlaceType.BARBERSHOP]: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  [PlaceType.GYM]: "bg-rose-500/15 text-rose-400 border-rose-500/30",
}

export const PlaceTypeBadge: React.FC<{ type: string }> = ({ type }) => {
  const t = useTranslations("placeTypes")
  if (!(type in STYLES)) return null
  const key = type as PlaceType
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STYLES[key]}`}>
      {PLACE_TYPE_ICONS[key]} {t(key)}
    </span>
  )
}
