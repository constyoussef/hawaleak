import { PlaceType } from '@hawaleak/types'

interface PlaceTypeBadgeProps {
  type: string | PlaceType
}

export const PlaceTypeBadge: React.FC<PlaceTypeBadgeProps> = ({ type }) => {
  switch (type) {
    case PlaceType.RESTAURANT:
    case 'RESTAURANT':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-500/15 text-orange-400 border border-orange-500/30">
          🍽️ مطعم
        </span>
      )
    case PlaceType.CAFE:
    case 'CAFE':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
          ☕ كافيه
        </span>
      )
    case PlaceType.PHARMACY:
    case 'PHARMACY':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
          💊 صيدلية
        </span>
      )
    case PlaceType.CLINIC:
    case 'CLINIC':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400 border border-blue-500/30">
          🏥 عيادة
        </span>
      )
    case PlaceType.BARBERSHOP:
    case 'BARBERSHOP':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-400 border border-purple-500/30">
          ✂️ صالون حلاقة
        </span>
      )
    case PlaceType.GYM:
    case 'GYM':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
          💪 جيم
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
          {type}
        </span>
      )
  }
}
