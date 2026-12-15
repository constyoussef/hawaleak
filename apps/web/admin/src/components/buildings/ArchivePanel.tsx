"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Archive, ArchiveRestore } from "lucide-react"
import { Button, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { archiveBuilding, restoreBuilding } from "@/lib/actions/buildings"
import type { BlockingPlace, LinkedPlace } from "@/lib/types/buildings"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"
import { BlockingPlaces } from "./BlockingPlaces"

/**
 * Archive or restore. Rendered for ADMIN only (UX: the API re-checks
 * `buildings.archive`). Archiving asks first; a 409 means places that are
 * not inactive still link to the building, and lists them.
 */
export function ArchivePanel({ id, archived, places }: { id: string; archived: boolean; places: LinkedPlace[] }) {
  const t = useTranslations("buildings.archive")
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<{ message: string | null; blocking: BlockingPlace[] } | null>(null)

  const run = async () => {
    if (!archived) {
      const ok = await confirm({ title: t("confirmTitle"), description: t("confirmBody"), confirmLabel: t("archive"), destructive: true })
      if (!ok) return
    }
    setPending(true)
    setProblem(null)
    const result = archived ? await restoreBuilding(id) : await archiveBuilding(id)
    setPending(false)
    if (!result.ok) {
      setProblem({
        message: result.code === "BUILDING_HAS_PLACES" ? t("hasPlaces") : result.message,
        blocking: result.code === "BUILDING_HAS_PLACES" ? (result.places ?? places.filter((p) => p.branchStatus !== "INACTIVE")) : [],
      })
      return
    }
    toast({ title: t(archived ? "restored" : "archived"), tone: "success" })
    router.refresh()
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">{t(archived ? "restoreHint" : "archiveHint")}</p>
      {problem && (
        <InlineAlert>
          {problem.message ?? t("error")}
          <BlockingPlaces places={problem.blocking} />
        </InlineAlert>
      )}
      <Button type="button" variant={archived ? "secondary" : "destructive"} loading={pending} onClick={() => void run()}>
        {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
        {t(archived ? "restore" : "archive")}
      </Button>
      {dialog}
    </div>
  )
}
