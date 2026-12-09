"use client"

import * as React from "react"
import { cn } from "@hawaleak/utils"
import { Label } from "./label"

type ControlProps = {
  id?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean
  "aria-required"?: boolean
}

export interface FieldProps {
  label: React.ReactNode
  /** One control (Input, Textarea, SelectTrigger, …); gets id and aria wiring. */
  children: React.ReactElement<ControlProps>
  helper?: React.ReactNode
  error?: React.ReactNode
  required?: boolean
  /** Shown after the label for required fields, e.g. "*" or "مطلوب". */
  requiredMark?: React.ReactNode
  className?: string
}

/** Label + control + helper or error, with ids and aria wired up. */
export function Field({ label, children, helper, error, required, requiredMark = "*", className }: FieldProps) {
  const auto = React.useId()
  const id = children.props.id ?? auto
  const noteId = `${id}-note`
  const note = error ?? helper
  const control = React.cloneElement(children, {
    id,
    "aria-describedby": note ? noteId : children.props["aria-describedby"],
    "aria-invalid": error ? true : children.props["aria-invalid"],
    "aria-required": required || undefined,
  })
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span aria-hidden className="ms-1 text-danger">
            {requiredMark}
          </span>
        ) : null}
      </Label>
      {control}
      {note ? (
        <p id={noteId} role={error ? "alert" : undefined} className={cn("text-[13px] leading-5", error ? "text-danger" : "text-ink-2")}>
          {note}
        </p>
      ) : null}
    </div>
  )
}
