"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import type { Category } from "@hawaleak/types"
import { Button, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { PlaceForm } from "@/components/forms/PlaceForm"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { useConfirm } from "@/components/ui/useConfirm"
import { deletePlace, updatePlace } from "@/lib/actions/places"
import { linkErrorField } from "@/lib/buildings/errors"
import type { PickerBuilding } from "@/lib/types/buildings"

interface EditPlaceFormProps {
  id: string
  categories: Category[]
  categoryId: string
  hasDoctors: boolean
  name: string
  place: Record<string, unknown>
  /** UX only — the API rejects DELETE from non-admins regardless. */
  canDelete: boolean
  /** The building the place is in, with its entrances, floors and units. */
  initialBuilding: PickerBuilding | null
  /** The place's area slug, for the building search. */
  areaSlug: string | null
}

export function EditPlaceForm({ id, categories, categoryId, hasDoctors, name, place, canDelete, initialBuilding, areaSlug }: EditPlaceFormProps) {
  const t = useTranslations("entry.edit")
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<"save" | "delete" | null>(null)
  const [reason, setReason] = useState<string | null>(null)

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setIsSaving(true)
    setError(null)
    const result = await updatePlace(id, payload).catch(() => ({ ok: false as const, message: null, code: undefined as string | undefined }))
    if (result.ok) {
      toast({ title: t("saved"), tone: "success" })
      router.push("/entry/places")
      return
    }
    setIsSaving(false)
    // A building-link error shows beside its field in the form, not up here.
    if (linkErrorField(result.code)) return { code: result.code }
    setReason(result.message)
    setError("save")
    return { code: result.code }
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
      {error === "save" && <InlineAlert>{reason ? t("saveErrorWithReason", { reason }) : t("saveError")}</InlineAlert>}
      {error === "delete" && <InlineAlert>{t("deleteError")}</InlineAlert>}

      <PlaceForm
        categories={categories}
        categoryId={categoryId}
        place={place}
        hasDoctors={hasDoctors}
        onSubmit={handleSubmit}
        isLoading={isSaving}
        initialBuilding={initialBuilding}
        areaSlug={areaSlug}
      />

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
