"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PlaceType } from "@hawaleak/types"
import { useRouter } from "@/i18n/navigation"
import { PLACE_FORMS } from "@/components/forms/formMap"
import { deletePlace, updatePlace } from "@/lib/actions/places"

interface EditPlaceFormProps {
  id: string
  type: PlaceType
  place: Record<string, unknown>
  /** UX only — the API rejects DELETE from non-admins regardless. */
  canDelete: boolean
}

export function EditPlaceForm({ id, type, place, canDelete }: EditPlaceFormProps) {
  const t = useTranslations("entry.edit")
  const router = useRouter()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<"save" | "delete" | null>(null)
  const Form = PLACE_FORMS[type]

  const handleSubmit = async (data: Record<string, unknown>) => {
    setIsSaving(true)
    setError(null)
    try {
      await updatePlace(id, data)
      router.push("/entry/places")
    } catch {
      setError("save")
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm(t("confirmDelete"))) return
    setError(null)
    try {
      await deletePlace(id)
      router.push("/entry/places")
    } catch {
      setError("delete")
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {t(error === "save" ? "saveError" : "deleteError")}
        </p>
      )}

      <Form defaultValues={place} onSubmit={handleSubmit} isLoading={isSaving} isEditing />

      {canDelete && (
        <div className="flex justify-end border-t border-border pt-4">
          <button
            type="button"
            onClick={handleDelete}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-destructive/10 text-destructive border border-destructive/20 text-sm font-medium hover:bg-destructive hover:text-destructive-foreground transition-colors"
          >
            <Trash2 size={16} />
            <span>{t("delete")}</span>
          </button>
        </div>
      )}
    </div>
  )
}
