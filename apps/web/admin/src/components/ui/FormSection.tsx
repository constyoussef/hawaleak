import React from "react"
import { ChevronDown } from "lucide-react"

interface FormSectionProps {
  title: string
  /** A small glyph, e.g. a lucide icon or PlaceTypeIcon. */
  icon?: React.ReactNode
  defaultOpen?: boolean
  children: React.ReactNode
}

/** Collapsible form card. Native <details>, so it works without JS. */
export const FormSection: React.FC<FormSectionProps> = ({ title, icon, defaultOpen = true, children }) => (
  <details
    open={defaultOpen}
    className="group rounded-lg border border-separator bg-surface [&_summary::-webkit-details-marker]:hidden"
  >
    <summary className="flex cursor-pointer select-none items-center justify-between gap-3 rounded-lg px-5 py-4 text-base font-bold text-ink hover:bg-surface-2/50 sm:px-6">
      <span className="flex items-center gap-2.5">
        {icon ? <span className="inline-flex text-ink-2 [&_svg]:size-5">{icon}</span> : null}
        {title}
      </span>
      <ChevronDown aria-hidden className="size-5 text-ink-3 transition-transform group-open:rotate-180" />
    </summary>
    <div className="space-y-4 border-t border-separator px-5 py-5 sm:px-6">{children}</div>
  </details>
)
