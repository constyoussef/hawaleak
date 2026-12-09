"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PlaceType } from "@hawaleak/types"
import { Button, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { PLACE_FORMS } from "@/components/forms/formMap"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { useConfirm } from "@/components/ui/useConfirm"
import { deletePlace, updatePlace } from "@/lib/actions/places"

interface EditPlaceFormProps {
  id: string
  type: PlaceType
  name: string
  place: Record<string, unknown>
  /** UX only — the API rejects DELETE from non-admins regardless. */
  canDelete: boolean
}

export function EditPlaceForm({ id, type, name, place, canDelete }: EditPlaceFormProps) {
  const t = useTranslations("entry.edit")
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<"save" | "delete" | null>(null)
  const Form = PLACE_FORMS[type]

  const handleSubmit = async (data: Record<string, unknown>) => {
    setIsSaving(true)
    setError(null)
    try {
      await updatePlace(id, data)
      toast({ title: t("saved"), tone: "success" })
      router.push("/entry/places")
    } catch {
      setError("save")
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("confirmDeleteTitle", { name }),
      description: t("confirmDelete"),
      confirmLabel: t("delete"),
      destructive: true,
    })
    if (!ok) return
    setError(null)
    setIsDeleting(true)
    try {
      await deletePlace(id)
      toast({ title: t("deleted", { name }), tone: "success" })
      router.push("/entry/places")
    } catch {
      setError("delete")
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {error && <InlineAlert>{t(error === "save" ? "saveError" : "deleteError")}</InlineAlert>}

      <Form defaultValues={place} onSubmit={handleSubmit} isLoading={isSaving} />

      {canDelete && (
        <section aria-labelledby="danger-title" className="flex flex-col gap-3 rounded-lg border border-danger/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 id="danger-title" className="text-base font-bold text-ink">{t("dangerTitle")}</h2>
            <p className="text-sm text-ink-2">{t("dangerHint")}</p>
          </div>
          <Button type="button" variant="destructive" onClick={handleDelete} loading={isDeleting} disabled={isSaving}>
            <Trash2 aria-hidden />
            {t("delete")}
          </Button>
        </section>
      )}
      {dialog}
    </div>
  )
}
