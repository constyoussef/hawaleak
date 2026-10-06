import type { LucideIcon } from "lucide-react"

interface StatCardProps {
  label: string
  value: number | string
  icon: LucideIcon
  /** Tailwind text color class, e.g. "text-emerald-500". */
  tone?: string
  /** Matching translucent background, e.g. "bg-emerald-500/10". */
  toneBg?: string
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "text-primary",
  toneBg = "bg-primary/10",
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <h3 className={`text-3xl font-bold mt-1 ${tone === "text-primary" ? "text-foreground" : tone}`}>
          {value}
        </h3>
      </div>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${toneBg} ${tone}`}>
        <Icon size={24} />
      </div>
    </div>
  )
}
