"use client"

import { useEffect } from "react"
import { useTranslations } from "next-intl"

/** Shared error boundary body for the admin and entry sections. */
export function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors")
  useEffect(() => console.error(error), [error])

  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-8 text-center space-y-3">
      <h2 className="font-bold text-foreground">{t("title")}</h2>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
      <button
        type="button"
        onClick={reset}
        className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
      >
        {t("retry")}
      </button>
    </div>
  )
}
