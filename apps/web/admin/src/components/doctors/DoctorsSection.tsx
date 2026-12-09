"use client"

import { useState, useTransition } from "react"
import { BadgeCheck, Pencil, Plus, Stethoscope, Trash2, UserMinus } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PublicDoctor } from "@hawaleak/types"
import { Badge, Button, Card } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { useConfirm } from "@/components/ui/useConfirm"
import {
  deleteDoctor,
  removeDoctorFromClinic,
  verifyDoctor,
  type DoctorActionResult,
} from "@/lib/actions/doctors"
import { DoctorForm, minToTime } from "./DoctorForm"

interface DoctorsSectionProps {
  placeId: string
  doctors: PublicDoctor[]
  /** UX only — the API rejects DELETE /doctors/:id from non-admins regardless. */
  canDelete: boolean
}

export function DoctorsSection({ placeId, doctors, canDelete }: DoctorsSectionProps) {
  const t = useTranslations("doctors")
  const router = useRouter()
  const [editing, setEditing] = useState<PublicDoctor | "new" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const { confirm, dialog } = useConfirm()

  const act = (fn: () => Promise<DoctorActionResult>) => {
    setError(null)
    startTransition(async () => {
      const result = await fn()
      if (result.ok) router.refresh()
      else setError(result.error)
    })
  }

  const hoursSummary = (d: PublicDoctor) => {
    const practice = d.practices.find((p) => p.place.id === placeId)
    if (!practice || practice.hours.length === 0) return t("noHours")
    if (practice.today.length === 0) return t("noSessionToday")
    return t("today", {
      sessions: practice.today
        .map((s) => `${minToTime(s.opensMin)}–${minToTime(s.closesMin)}`)
        .join(", "),
    })
  }

  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-base font-bold text-ink">
          <span aria-hidden className="inline-flex size-10 items-center justify-center rounded-sm bg-cat-indigo-soft text-cat-indigo">
            <Stethoscope className="size-5" />
          </span>
          {t("title")}
        </h2>
        {editing === null && (
          <Button type="button" size="sm" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            {t("add")}
          </Button>
        )}
      </div>

      {error && (
        <InlineAlert>
          {t("actionError")}: {error}
        </InlineAlert>
      )}

      {editing !== null && (
        <DoctorForm
          key={editing === "new" ? "new" : editing.id}
          placeId={placeId}
          doctor={editing === "new" ? undefined : editing}
          onCancel={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            router.refresh()
          }}
        />
      )}

      {doctors.length === 0 ? (
        editing === null && <p className="text-sm text-ink-2">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-separator rounded-md border border-separator">
          {doctors.map((d) => {
            const practice = d.practices.find((p) => p.place.id === placeId)
            return (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                    {t(`titles.${d.title}`)} {d.name}
                    {d.verifiedAt && (
                      <Badge tone="brand">
                        <BadgeCheck aria-hidden />
                        {t("verified")}
                      </Badge>
                    )}
                  </p>
                  <p className="text-sm text-ink-2">
                    {t(`specialties.${d.specialty}`)}
                    {" · "}
                    {practice?.fee != null ? t("feeValue", { fee: practice.fee }) : t("noFee")}
                    {" · "}
                    {hoursSummary(d)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setEditing(d)}>
                    <Pencil aria-hidden />
                    {t("edit")}
                  </Button>
                  <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => act(() => verifyDoctor(placeId, d.id))}>
                    <BadgeCheck aria-hidden />
                    {t("verify")}
                  </Button>
                  <Button
                    type="button"
                    variant="plain"
                    size="sm"
                    disabled={pending}
                    onClick={async () => {
                      const ok = await confirm({
                        title: t("confirmRemoveTitle"),
                        description: t("confirmRemove", { name: d.name }),
                        confirmLabel: t("remove"),
                        destructive: true,
                      })
                      if (ok) act(() => removeDoctorFromClinic(placeId, d.id))
                    }}
                  >
                    <UserMinus aria-hidden />
                    {t("remove")}
                  </Button>
                  {canDelete && (
                    <Button
                      type="button"
                      variant="plain"
                      size="sm"
                      disabled={pending}
                      className="text-danger hover:bg-danger-soft"
                      onClick={async () => {
                        const ok = await confirm({
                          title: t("confirmDeleteTitle"),
                          description: t("confirmDelete", { name: d.name }),
                          confirmLabel: t("delete"),
                          destructive: true,
                        })
                        if (ok) act(() => deleteDoctor(placeId, d.id))
                      }}
                    >
                      <Trash2 aria-hidden />
                      {t("delete")}
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {dialog}
    </Card>
  )
}
