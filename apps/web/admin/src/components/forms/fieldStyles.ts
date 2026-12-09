import { fieldClasses } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"

// Plain module (no "use client") so server pages get the strings, not
// client references.

/** Text inputs; same chrome as @hawaleak/ui's Input. */
export const inputClass = cn(fieldClasses, "h-11")
export const textareaClass = cn(fieldClasses, "min-h-20 py-2.5 leading-7")
/** Native <select> (works in GET forms and with react-hook-form's register). */
export const selectClass = cn(fieldClasses, "h-11 cursor-pointer pe-9")
/** Native checkbox tinted with the brand colour. */
export const checkboxClass = "size-[18px] shrink-0 cursor-pointer rounded-xs border-separator accent-brand"
