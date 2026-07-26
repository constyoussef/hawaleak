import { EntryStatus } from '@hawaleak/types'

interface PlaceStatusBadgeProps {
  status?: string | EntryStatus
}

export const PlaceStatusBadge: React.FC<PlaceStatusBadgeProps> = ({
  status,
}) => {
  switch (status) {
    case EntryStatus.COMPLETE:
    case 'COMPLETE':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
          مكتمل
        </span>
      )
    case EntryStatus.IN_PROGRESS:
    case 'IN_PROGRESS':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/30">
          قيد العمل
        </span>
      )
    case EntryStatus.NEEDS_REVIEW:
    case 'NEEDS_REVIEW':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30">
          يحتاج مراجعة
        </span>
      )
    case EntryStatus.NOT_STARTED:
    case 'NOT_STARTED':
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
          لم يبدأ
        </span>
      )
  }
}
