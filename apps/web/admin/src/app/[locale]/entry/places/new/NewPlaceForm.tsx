"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import type { Category } from "@hawaleak/types"
import { useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { PlaceForm } from "@/components/forms/PlaceForm"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { createPlace } from "@/lib/actions/places"
import { linkErrorField } from "@/lib/buildings/errors"

export function NewPlaceForm({ categories, categoryId }: { categories: Category[]; categoryId: string }) {
  const t = useTranslations("entry.new")
  const router = useRouter()
  const toast = useToast()
  const [isLoading, setIsLoading] = useState(false)
  // false: no error; null: generic error; string: the API's reason.
  const [error, setError] = useState<string | null | false>(false)

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setIsLoading(true)
    setError(false)
    const result = await createPlace(payload).catch(() => ({ ok: false as const, message: null, code: undefined as string | undefined }))
    if (result.ok) {
      toast({ title: t("created"), tone: "success" })
      router.push("/entry/places")
      return
    }
    setIsLoading(false)
    // A building-link error shows beside its field in the form, not up here.
    if (linkErrorField(result.code)) return { code: result.code }
    setError(result.message)
    return { code: result.code }
  }

  return (
    <div className="space-y-4">
      {error !== false && <InlineAlert>{error ? t("errorWithReason", { reason: error }) : t("error")}</InlineAlert>}
      <PlaceForm categories={categories} categoryId={categoryId} onSubmit={handleSubmit} isLoading={isLoading} />
    </div>
  )
}
