"use client"

import * as React from "react"
import * as ToastPrimitive from "@radix-ui/react-toast"
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react"
import { cn } from "@hawaleak/utils"

export type ToastTone = "success" | "error" | "info"

export interface ToastOptions {
  title: string
  description?: string
  tone?: ToastTone
  /** ms; errors stay longer by default. */
  duration?: number
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "tone">> {
  id: number
  description?: string
  duration: number
}

const ToastContext = React.createContext<((t: ToastOptions) => void) | null>(null)

const TONE: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: "text-open" },
  error: { icon: AlertCircle, className: "text-danger" },
  info: { icon: Info, className: "text-info" },
}

/** Wrap the app once; call `useToast()` anywhere below. */
export function ToastProvider({ children, closeLabel }: { children: React.ReactNode; closeLabel: string }) {
  const [items, setItems] = React.useState<ToastItem[]>([])
  const nextId = React.useRef(0)

  const show = React.useCallback((t: ToastOptions) => {
    const tone = t.tone ?? "success"
    const id = ++nextId.current
    setItems((prev) => [...prev, { id, title: t.title, description: t.description, tone, duration: t.duration ?? (tone === "error" ? 8000 : 4000) }])
  }, [])

  return (
    <ToastContext.Provider value={show}>
      <ToastPrimitive.Provider swipeDirection="down">
        {children}
        {items.map((item) => {
          const { icon: Icon, className } = TONE[item.tone]
          return (
            <ToastPrimitive.Root
              key={item.id}
              duration={item.duration}
              type={item.tone === "error" ? "foreground" : "background"}
              onOpenChange={(open) => {
                if (!open) setItems((prev) => prev.filter((x) => x.id !== item.id))
              }}
              className="flex items-start gap-3 rounded-md border border-separator bg-surface p-4 text-ink shadow-overlay animate-hk-pop-in data-[swipe=move]:translate-y-[var(--radix-toast-swipe-move-y)]"
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", className)} aria-hidden />
              <div className="min-w-0 flex-1">
                <ToastPrimitive.Title className="text-[15px] font-semibold">{item.title}</ToastPrimitive.Title>
                {item.description ? (
                  <ToastPrimitive.Description className="mt-0.5 text-sm leading-6 text-ink-2">{item.description}</ToastPrimitive.Description>
                ) : null}
              </div>
              <ToastPrimitive.Close aria-label={closeLabel} className="-m-1 inline-flex size-8 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-2">
                <X className="size-4" aria-hidden />
              </ToastPrimitive.Close>
            </ToastPrimitive.Root>
          )
        })}
        <ToastPrimitive.Viewport className="fixed bottom-0 end-0 z-[60] flex w-full max-w-sm flex-col gap-2 p-4 outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const show = React.useContext(ToastContext)
  if (!show) throw new Error("useToast must be used inside <ToastProvider>")
  return show
}
