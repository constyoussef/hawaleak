"use client"

import { BadgeCheck } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, useTransition } from "react"
import { verifyPlace } from "@/lib/actions/places"

export function VerifyButton({ id }: { id: string }) {
  const t = useTranslations("entry.qa")
  const [pending, startTransition] = useTransition()
  const [failed, setFailed] = useState(false)

  const onClick = () => {
    setFailed(false)
    startTransition(async () => {
      try {
        await verifyPlace(id)
      } catch {
        setFailed(true)
      }
    })
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
      >
        <BadgeCheck size={14} />
        <span>{pending ? t("verifying") : t("markVerified")}</span>
      </button>
      {failed && (
        <span role="alert" className="text-xs text-destructive">
          {t("verifyError")}
        </span>
      )}
    </div>
  )
}
