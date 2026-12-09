import * as React from "react"
import { cn } from "@hawaleak/utils"

/** Pulse is dropped under prefers-reduced-motion. */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("rounded-sm bg-surface-2 motion-safe:animate-pulse", className)} {...props} />
}

export { Skeleton }
