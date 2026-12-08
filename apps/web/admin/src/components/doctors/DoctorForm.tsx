"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { DoctorTitle, Specialty, type PublicDoctor } from "@hawaleak/types"
import { createDoctor, updateDoctor } from "@/lib/actions/doctors"
import {
  doctorFormSchema,
  type DoctorFormData,
  type DoctorHoursRow,
} from "@/lib/validations/doctor.schema"
import { inputClass } from "@/components/forms/fields"

const DAYS = [0, 1, 2, 3, 4, 5, 6]

export function minToTime(min: number) {
  const m = min >= 1440 ? 0 : min
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
}

function timeToMin(value: string) {
  const [h, m] = value.split(":").map(Number)
  return (h || 0) * 60 + (m || 0)
}

function initialValues(doctor?: PublicDoctor, placeId?: string): DoctorFormData {
  const practice = doctor?.practices.find((p) => p.place.id === placeId)
  return {
    name: doctor?.name ?? "",
    nameAr: doctor?.nameAr ?? "",
    title: doctor?.title ?? DoctorTitle.DOCTOR,
    specialty: doctor?.specialty ?? Specialty.GENERAL,
    // Staff responses include notes (the API omits them only for anonymous callers).
    notes: (doctor as (PublicDoctor & { notes?: string | null }) | undefined)?.notes ?? "",
    fee: practice?.fee != null ? String(practice.fee) : "",
    bookingByPhone: practice?.bookingByPhone ?? false,
    bookingPhone: practice?.bookingPhone ?? "",
    hours: (practice?.hours ?? []).map((h) => ({
      weekday: h.weekday,
      opensMin: h.opensMin,
      closesMin: h.closesMin,
    })),
  }
}

interface DoctorFormProps {
  placeId: string
  /** Present when editing; absent when adding. */
  doctor?: PublicDoctor
  onDone: () => void
  onCancel: () => void
}

export function DoctorForm({ placeId, doctor, onDone, onCancel }: DoctorFormProps) {
  const t = useTranslations("doctors")
  const [values, setValues] = useState<DoctorFormData>(() => initialValues(doctor, placeId))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof DoctorFormData>(key: K, value: DoctorFormData[K]) =>
    setValues((v) => ({ ...v, [key]: value }))

  const setRow = (index: number, patch: Partial<DoctorHoursRow>) =>
    set(
      "hours",
      values.hours.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    )

  const errorText = (key: string) =>
    errors[key] ? <p className="text-xs text-destructive mt-1">{t(`errors.${errors[key]}`)}</p> : null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setApiError(null)
    const parsed = doctorFormSchema.safeParse(values)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0])
        if (!next[key]) next[key] = issue.message in t.raw("errors") ? issue.message : "invalid"
      }
      setErrors(next)
      return
    }
    setErrors({})
    const d = parsed.data
    const practice = {
      fee: d.fee === "" ? null : Number(d.fee),
      bookingByPhone: d.bookingByPhone,
      bookingPhone: d.bookingPhone === "" ? null : d.bookingPhone,
      hours: d.hours,
    }
    // Empty optional text is omitted on create; on edit notes are sent as shown (prefilled).
    const doctorFields = {
      name: d.name,
      nameAr: d.nameAr || undefined,
      title: d.title,
      specialty: d.specialty,
      notes: d.notes,
    }

    setSaving(true)
    const result = doctor
      ? await updateDoctor(placeId, doctor.id, doctorFields, practice)
      : await createDoctor(placeId, {
          ...doctorFields,
          notes: d.notes || undefined,
          practice: { placeId, ...practice },
        })
    setSaving(false)
    if (result.ok) onDone()
    else setApiError(result.error)
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4 rounded-xl border border-border bg-background p-4"
    >
      <h4 className="font-semibold text-foreground">
        {doctor ? t("editTitle") : t("addTitle")}
      </h4>

      {apiError && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {t("saveError")}: {apiError}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">
            {t("fields.name")}
            <span className="text-destructive ms-1">*</span>
          </label>
          <input
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            className={inputClass}
            maxLength={120}
          />
          {errorText("name")}
        </div>
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">{t("fields.nameAr")}</label>
          <input
            value={values.nameAr}
            onChange={(e) => set("nameAr", e.target.value)}
            className={inputClass}
            dir="rtl"
            maxLength={120}
          />
          {errorText("nameAr")}
        </div>
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">{t("fields.title")}</label>
          <select
            value={values.title}
            onChange={(e) => set("title", e.target.value as DoctorTitle)}
            className={inputClass}
          >
            {Object.values(DoctorTitle).map((v) => (
              <option key={v} value={v}>
                {t(`titles.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">{t("fields.specialty")}</label>
          <select
            value={values.specialty}
            onChange={(e) => set("specialty", e.target.value as Specialty)}
            className={inputClass}
          >
            {Object.values(Specialty).map((v) => (
              <option key={v} value={v}>
                {t(`specialties.${v}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-foreground mb-1">{t("fields.notes")}</label>
          <textarea
            value={values.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={2}
            maxLength={500}
            className={inputClass}
          />
          {errorText("notes")}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-border pt-4">
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">{t("fields.fee")}</label>
          <input
            value={values.fee}
            onChange={(e) => set("fee", e.target.value)}
            inputMode="numeric"
            dir="ltr"
            className={inputClass}
          />
          {errorText("fee")}
        </div>
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">{t("fields.bookingPhone")}</label>
          <input
            value={values.bookingPhone}
            onChange={(e) => set("bookingPhone", e.target.value)}
            type="tel"
            dir="ltr"
            maxLength={30}
            className={inputClass}
          />
          <span className="text-xs text-muted-foreground mt-1 block">{t("hints.bookingPhone")}</span>
          {errorText("bookingPhone")}
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={values.bookingByPhone}
            onChange={(e) => set("bookingByPhone", e.target.checked)}
            className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
          />
          {t("fields.bookingByPhone")}
        </label>
      </div>

      <fieldset className="space-y-2 border-t border-border pt-4">
        <legend className="text-sm font-medium text-foreground mb-1">{t("fields.hours")}</legend>
        <p className="text-xs text-muted-foreground">{t("hints.hours")}</p>
        {values.hours.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("noHours")}</p>
        )}
        {values.hours.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <select
              value={row.weekday}
              onChange={(e) => setRow(i, { weekday: Number(e.target.value) })}
              className={`${inputClass} !w-auto`}
              aria-label={t("hoursDay")}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {t(`days.${d}`)}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-sm text-muted-foreground">
              {t("hoursFrom")}
              <input
                type="time"
                value={minToTime(row.opensMin)}
                onChange={(e) => setRow(i, { opensMin: timeToMin(e.target.value) })}
                className={`${inputClass} !w-auto`}
                dir="ltr"
              />
            </label>
            <label className="flex items-center gap-1 text-sm text-muted-foreground">
              {t("hoursTo")}
              <input
                type="time"
                value={minToTime(row.closesMin)}
                onChange={(e) => setRow(i, { closesMin: timeToMin(e.target.value) })}
                className={`${inputClass} !w-auto`}
                dir="ltr"
              />
            </label>
            <button
              type="button"
              onClick={() => set("hours", values.hours.filter((_, j) => j !== i))}
              className="p-2 rounded-lg text-destructive hover:bg-destructive/10"
              aria-label={t("hoursRemove")}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {errorText("hours")}
        <button
          type="button"
          onClick={() =>
            set("hours", [...values.hours, { weekday: 6, opensMin: 16 * 60, closesMin: 20 * 60 }])
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-sm hover:bg-accent"
        >
          <Plus size={14} />
          {t("hoursAdd")}
        </button>
      </fieldset>

      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="px-4 py-2 rounded-lg border border-border text-sm hover:bg-accent disabled:opacity-50"
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {saving ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  )
}
