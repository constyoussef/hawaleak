import { useTranslations } from "next-intl"
import { EntryStatus } from "@hawaleak/types"
import { Badge, type BadgeProps } from "@hawaleak/ui"

const TONES: Record<EntryStatus, NonNullable<BadgeProps["tone"]>> = {
  [EntryStatus.COMPLETE]: "success",
  [EntryStatus.IN_PROGRESS]: "warning",
  [EntryStatus.NEEDS_REVIEW]: "danger",
  [EntryStatus.NOT_STARTED]: "neutral",
}

export const PlaceStatusBadge: React.FC<{ status?: string }> = ({ status }) => {
  const t = useTranslations("status")
  const key = (status && status in TONES ? status : EntryStatus.NOT_STARTED) as EntryStatus
  return <Badge tone={TONES[key]}>{t(key)}</Badge>
}
