"use client"

import { BadgeCheck } from "lucide-react"
import { useTranslations } from "next-intl"
import { useTransition } from "react"
import { Button, useToast } from "@hawaleak/ui"
import { verifyPlace } from "@/lib/actions/places"

export function VerifyButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations("entry.qa")
  const toast = useToast()
  const [pending, startTransition] = useTransition()

  const onClick = () => {
    startTransition(async () => {
      try {
        await verifyPlace(id)
        toast({ title: t("verified", { name }), tone: "success" })
      } catch {
        toast({ title: t("verifyError"), tone: "error" })
      }
    })
  }

  return (
    <Button type="button" variant="secondary" size="sm" onClick={onClick} loading={pending}>
      {!pending && <BadgeCheck aria-hidden className="text-open" />}
      {pending ? t("verifying") : t("markVerified")}
    </Button>
  )
}
