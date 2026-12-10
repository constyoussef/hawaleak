"use client"

import * as Sentry from "@sentry/nextjs"
import { useEffect } from "react"
import { AlertTriangle, RotateCw } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@hawaleak/ui"

/** Shared error boundary body for the admin and entry sections. */
export function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors")
  useEffect(() => {
    console.error(error)
    Sentry.captureException(error)
  }, [error])

  return (
    <div role="alert" className="flex flex-col items-center rounded-lg border border-danger/30 bg-danger-soft px-6 py-12 text-center">
      <div aria-hidden className="mb-4 inline-flex size-12 items-center justify-center rounded-md bg-surface text-danger">
        <AlertTriangle className="size-6" />
      </div>
      <h2 className="text-lg font-bold text-ink">{t("title")}</h2>
      <p className="mt-1.5 max-w-sm text-[15px] leading-7 text-ink-2">{t("description")}</p>
      <Button variant="secondary" className="mt-6" onClick={reset}>
        <RotateCw aria-hidden />
        {t("retry")}
      </Button>
    </div>
  )
}
