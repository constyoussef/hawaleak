"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { useConfirm } from "@/components/ui/useConfirm"
import { deletePlace } from "@/lib/actions/places"

/** Row-level delete for the places list. ADMIN only: the API rejects anyone else. */
export function DeletePlaceButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations("entry.edit")
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [isDeleting, setIsDeleting] = useState(false)

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("confirmDeleteTitle", { name }),
      description: t("confirmDelete"),
      confirmLabel: t("delete"),
      destructive: true,
    })
    if (!ok) return
    setIsDeleting(true)
    try {
      await deletePlace(id)
      toast({ title: t("deleted", { name }), tone: "success" })
      router.refresh()
    } catch {
      toast({ title: t("deleteError"), tone: "error" })
      setIsDeleting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleDelete}
        disabled={isDeleting}
        className="inline-flex size-9 items-center justify-center rounded-sm text-ink-2 transition-colors hover:bg-danger-soft hover:text-danger disabled:pointer-events-none disabled:opacity-50"
        title={t("delete")}
        aria-label={`${t("delete")}: ${name}`}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
      {dialog}
    </>
  )
}
