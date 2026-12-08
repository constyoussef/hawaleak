"use client"

import { useState, useTransition } from "react"
import { BadgeCheck, Pencil, Plus, Stethoscope, Trash2, UserMinus } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PublicDoctor } from "@hawaleak/types"
import { useRouter } from "@/i18n/navigation"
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
    <section className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold text-foreground">
          <Stethoscope size={18} />
          {t("title")}
        </h3>
        {editing === null && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
          >
            <Plus size={14} />
            {t("add")}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {t("actionError")}: {error}
        </p>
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
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {doctors.map((d) => {
            const practice = d.practices.find((p) => p.place.id === placeId)
            return (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="space-y-0.5">
                  <p className="font-medium text-foreground">
                    {t(`titles.${d.title}`)} {d.name}
                    {d.verifiedAt && (
                      <span className="ms-2 inline-flex items-center gap-1 text-xs text-primary">
                        <BadgeCheck size={14} />
                        {t("verified")}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t(`specialties.${d.specialty}`)}
                    {" · "}
                    {practice?.fee != null ? t("feeValue", { fee: practice.fee }) : t("noFee")}
                    {" · "}
                    {hoursSummary(d)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setEditing(d)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border text-xs hover:bg-accent disabled:opacity-60"
                  >
                    <Pencil size={14} />
                    {t("edit")}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => act(() => verifyDoctor(placeId, d.id))}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-60"
                  >
                    <BadgeCheck size={14} />
                    {t("verify")}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (confirm(t("confirmRemove", { name: d.name }))) {
                        act(() => removeDoctorFromClinic(placeId, d.id))
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border text-xs hover:bg-accent disabled:opacity-60"
                  >
                    <UserMinus size={14} />
                    {t("remove")}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        if (confirm(t("confirmDelete", { name: d.name }))) {
                          act(() => deleteDoctor(placeId, d.id))
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-destructive/10 text-destructive border border-destructive/20 text-xs hover:bg-destructive hover:text-destructive-foreground disabled:opacity-60"
                    >
                      <Trash2 size={14} />
                      {t("delete")}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
