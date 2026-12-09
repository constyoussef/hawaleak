"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { PlaceType } from "@hawaleak/types"
import { useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { PLACE_FORMS } from "@/components/forms/formMap"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { createPlace } from "@/lib/actions/places"

export function NewPlaceForm({ type }: { type: PlaceType }) {
  const t = useTranslations("entry.new")
  const router = useRouter()
  const toast = useToast()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(false)
  const Form = PLACE_FORMS[type]

  const handleSubmit = async (data: Record<string, unknown>) => {
    setIsLoading(true)
    setError(false)
    try {
      await createPlace({ ...data, type })
      toast({ title: t("created"), tone: "success" })
      router.push("/entry/places")
    } catch {
      setError(true)
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      {error && <InlineAlert>{t("error")}</InlineAlert>}
      <Form onSubmit={handleSubmit} isLoading={isLoading} />
    </div>
  )
}
