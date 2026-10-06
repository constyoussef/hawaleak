import { useTranslations } from "next-intl"
import { EntryStatus } from "@hawaleak/types"

const STYLES: Record<EntryStatus, string> = {
  [EntryStatus.COMPLETE]: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  [EntryStatus.IN_PROGRESS]: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  [EntryStatus.NEEDS_REVIEW]: "bg-rose-500/15 text-rose-500 border-rose-500/30",
  [EntryStatus.NOT_STARTED]: "bg-muted text-muted-foreground border-border",
}

export const PlaceStatusBadge: React.FC<{ status?: string }> = ({ status }) => {
  const t = useTranslations("status")
  const key = (status && status in STYLES ? status : EntryStatus.NOT_STARTED) as EntryStatus
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STYLES[key]}`}>
      {t(key)}
    </span>
  )
}
