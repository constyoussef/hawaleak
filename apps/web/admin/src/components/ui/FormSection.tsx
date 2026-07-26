import React from "react"

interface FormSectionProps {
  title: string
  icon?: string
  defaultOpen?: boolean
  children: React.ReactNode
}

export const FormSection: React.FC<FormSectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  children,
}) => {
  return (
    <details
      open={defaultOpen}
      className="group rounded-xl border border-border bg-card p-4 shadow-sm transition-all [&_summary::-webkit-details-marker]:hidden"
    >
      <summary className="flex cursor-pointer items-center justify-between font-semibold text-card-foreground select-none">
        <div className="flex items-center gap-2 text-base">
          {icon && <span className="text-xl">{icon}</span>}
          <span>{title}</span>
        </div>
        <span className="text-muted-foreground transition-transform group-open:rotate-180">
          ▼
        </span>
      </summary>
      <div className="mt-4 pt-4 border-t border-border/50 space-y-4">
        {children}
      </div>
    </details>
  )
}
