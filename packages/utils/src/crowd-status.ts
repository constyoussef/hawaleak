export function crowdStatusColor(status: "LOW" | "MODERATE" | "HIGH"): string {
  switch (status) {
    case "LOW":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
    case "MODERATE":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
    case "HIGH":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
    default:
      return "bg-slate-500/15 text-slate-700 dark:text-slate-400 border-slate-500/30"
  }
}
