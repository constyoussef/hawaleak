"use client"

import { useCallback, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { ConfirmDialog } from "@hawaleak/ui"

export interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel: string
  destructive?: boolean
}

/**
 * Promise-based replacement for window.confirm, rendered with the design
 * system's ConfirmDialog. Render `dialog` once; `await confirm({...})`.
 */
export function useConfirm() {
  const t = useTranslations("common")
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  const settle = (ok: boolean) => {
    resolver.current?.(ok)
    resolver.current = null
    setOptions(null)
  }

  const confirm = useCallback((next: ConfirmOptions) => {
    resolver.current?.(false)
    setOptions(next)
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const dialog = (
    <ConfirmDialog
      open={options !== null}
      onOpenChange={(open) => {
        if (!open) settle(false)
      }}
      title={options?.title ?? ""}
      description={options?.description}
      confirmLabel={options?.confirmLabel ?? ""}
      cancelLabel={t("cancel")}
      destructive={options?.destructive}
      onConfirm={() => settle(true)}
    />
  )

  return { confirm, dialog }
}
