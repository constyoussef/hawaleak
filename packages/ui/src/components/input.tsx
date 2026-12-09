import * as React from "react"
import { cn } from "@hawaleak/utils"

/** Shared field chrome for Input, Textarea and the Select trigger. */
export const fieldClasses =
  "w-full rounded-sm border border-separator bg-surface px-3.5 text-[15px] text-ink transition-colors placeholder:text-ink-3 hover:border-ink-3/60 focus-visible:border-brand-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text/25 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger/25"

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Phone numbers, emails, URLs and codes stay left-to-right in RTL. */
  ltr?: boolean
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type = "text", ltr, ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    dir={ltr ? "ltr" : undefined}
    className={cn(fieldClasses, "h-11", ltr && "text-start", className)}
    {...props}
  />
))
Input.displayName = "Input"

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, rows = 4, ...props }, ref) => (
  <textarea ref={ref} rows={rows} className={cn(fieldClasses, "min-h-24 py-2.5 leading-7", className)} {...props} />
))
Textarea.displayName = "Textarea"

export { Input, Textarea }
