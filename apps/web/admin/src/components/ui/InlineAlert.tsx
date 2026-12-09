import { AlertCircle } from "lucide-react"
import { cn } from "@hawaleak/utils"

/** A short error line above a form or section. Announced to screen readers. */
export function InlineAlert({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn("flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger", className)}>
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
