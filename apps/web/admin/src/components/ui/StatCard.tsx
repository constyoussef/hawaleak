import type { LucideIcon } from "lucide-react"
import { cn } from "@hawaleak/utils"

export type StatTone = "brand" | "success" | "warning" | "danger" | "info" | "neutral"

const TONES: Record<StatTone, string> = {
  brand: "bg-brand-soft text-brand-text",
  success: "bg-open-soft text-open",
  warning: "bg-closing-soon-soft text-closing-soon",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-surface-2 text-ink-2",
}

interface StatCardProps {
  label: string
  value: number | string
  icon: LucideIcon
  tone?: StatTone
  /** Highlighted (e.g. the selected QA issue). */
  selected?: boolean
  /** The value is a placeholder ("soon"), not a number. */
  placeholder?: boolean
  className?: string
}

export function StatCard({ label, value, icon: Icon, tone = "brand", selected, placeholder, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "flex h-full items-center justify-between gap-4 rounded-lg border bg-surface p-5 transition-colors",
        selected ? "border-brand-text ring-1 ring-brand-text" : "border-separator",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-2">{label}</p>
        <p className={cn("mt-1 font-bold leading-9 tabular-nums", placeholder ? "text-lg text-ink-3" : "text-[28px] text-ink")}>{value}</p>
      </div>
      <div aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-md", TONES[tone])}>
        <Icon className="size-[22px]" />
      </div>
    </div>
  )
}
