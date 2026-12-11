import { CheckCircle2, CircleDashed, Hash, XCircle } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@hawaleak/utils"

export type TargetState = "met" | "notMet" | "noData" | "countOnly"

const VIEW: Record<TargetState, { icon: LucideIcon; classes: string }> = {
  met: { icon: CheckCircle2, classes: "bg-open-soft text-open" },
  notMet: { icon: XCircle, classes: "bg-danger-soft text-danger" },
  noData: { icon: CircleDashed, classes: "bg-surface-2 text-ink-2" },
  countOnly: { icon: Hash, classes: "bg-surface-2 text-ink-2" },
}

interface TargetTileProps {
  label: string
  value: string
  /** What the value is made of ("97 of 100 places"). */
  detail?: string
  /** The plan target in words. */
  target: string
  state: TargetState
  /** The state in words: the indicator never relies on colour alone. */
  statusLabel: string
}

/** A figure next to its plan target, with a met / not met badge that has an icon and text, not only a colour. */
export function TargetTile({ label, value, detail, target, state, statusLabel }: TargetTileProps) {
  const { icon: Icon, classes } = VIEW[state]
  return (
    <div className="flex h-full flex-col gap-3 rounded-lg border border-separator bg-surface p-5">
      <p className="text-sm font-medium text-ink-2">{label}</p>
      <p className="text-[28px] font-bold leading-9 tabular-nums text-ink">{value}</p>
      {detail ? <p className="-mt-2 text-sm text-ink-3">{detail}</p> : null}
      <p className="text-sm text-ink-2">{target}</p>
      <p className={cn("mt-auto inline-flex w-fit items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold", classes)}>
        <Icon aria-hidden className="size-4" />
        {statusLabel}
      </p>
    </div>
  )
}
