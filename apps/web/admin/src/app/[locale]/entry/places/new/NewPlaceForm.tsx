"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { PlaceType } from "@hawaleak/types"
import { useRouter } from "@/i18n/navigation"
import { PLACE_FORMS } from "@/components/forms/formMap"
import { createPlace } from "@/lib/actions/places"

export function NewPlaceForm({ type }: { type: PlaceType }) {
  const t = useTranslations("entry.new")
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(false)
  const Form = PLACE_FORMS[type]

  const handleSubmit = async (data: Record<string, unknown>) => {
    setIsLoading(true)
    setError(false)
    try {
      await createPlace({ ...data, type })
      router.push("/entry/places")
    } catch {
      setError(true)
      setIsLoading(false)
    }
  }

  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {t("error")}
        </p>
      )}
      <Form onSubmit={handleSubmit} isLoading={isLoading} />
    </>
  )
}
