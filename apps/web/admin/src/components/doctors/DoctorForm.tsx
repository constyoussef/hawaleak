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
import { Button, Field, Input, Textarea } from "@hawaleak/ui"
import { checkboxClass, selectClass } from "@/components/forms/fieldStyles"
import { InlineAlert } from "@/components/ui/InlineAlert"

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

  const errorFor = (key: string) =>
    errors[key] ? t(`errors.${errors[key]}` as Parameters<typeof t>[0]) : undefined

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setApiError(null)
    const parsed = doctorFormSchema.safeParse(values)
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0])
        if (!next[key]) next[key] = issue.message in (t.raw("errors" as Parameters<typeof t.raw>[0]) as Record<string, unknown>) ? issue.message : "invalid"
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
    <form onSubmit={submit} noValidate className="space-y-5 rounded-md border border-separator bg-canvas p-4 sm:p-5">
      <h3 className="text-base font-bold text-ink">{doctor ? t("editTitle") : t("addTitle")}</h3>

      {apiError && (
        <InlineAlert>
          {t("saveError")}: {apiError}
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t("fields.name")} required error={errorFor("name")}>
          <Input value={values.name} onChange={(e) => set("name", e.target.value)} maxLength={120} />
        </Field>
        <Field label={t("fields.nameAr")} error={errorFor("nameAr")}>
          <Input value={values.nameAr} onChange={(e) => set("nameAr", e.target.value)} dir="rtl" lang="ar" maxLength={120} />
        </Field>
        <Field label={t("fields.title")}>
          <select value={values.title} onChange={(e) => set("title", e.target.value as DoctorTitle)} className={selectClass}>
            {Object.values(DoctorTitle).map((v) => (
              <option key={v} value={v}>
                {t(`titles.${v}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("fields.specialty")}>
          <select value={values.specialty} onChange={(e) => set("specialty", e.target.value as Specialty)} className={selectClass}>
            {Object.values(Specialty).map((v) => (
              <option key={v} value={v}>
                {t(`specialties.${v}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("fields.notes")} error={errorFor("notes")} className="md:col-span-2">
          <Textarea value={values.notes} onChange={(e) => set("notes", e.target.value)} rows={2} maxLength={500} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-separator pt-5 md:grid-cols-2">
        <Field label={t("fields.fee")} error={errorFor("fee")}>
          <Input value={values.fee} onChange={(e) => set("fee", e.target.value)} inputMode="numeric" ltr />
        </Field>
        <Field label={t("fields.bookingPhone")} helper={t("hints.bookingPhone")} error={errorFor("bookingPhone")}>
          <Input value={values.bookingPhone} onChange={(e) => set("bookingPhone", e.target.value)} type="tel" ltr maxLength={30} />
        </Field>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-medium text-ink">
          <input
            type="checkbox"
            checked={values.bookingByPhone}
            onChange={(e) => set("bookingByPhone", e.target.checked)}
            className={checkboxClass}
          />
          {t("fields.bookingByPhone")}
        </label>
      </div>

      <fieldset className="space-y-3 border-t border-separator pt-5">
        <legend className="sr-only">{t("fields.hours")}</legend>
        <div aria-hidden>
          <p className="text-sm font-semibold text-ink">{t("fields.hours")}</p>
          <p className="text-[13px] text-ink-2">{t("hints.hours")}</p>
        </div>
        {values.hours.length === 0 && <p className="text-sm text-ink-2">{t("noHours")}</p>}
        {values.hours.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 rounded-sm bg-surface p-2">
            <select
              value={row.weekday}
              onChange={(e) => setRow(i, { weekday: Number(e.target.value) })}
              className={`${selectClass} w-auto`}
              aria-label={t("hoursDay")}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {t(`days.${d}` as Parameters<typeof t>[0])}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-ink-2">
              {t("hoursFrom")}
              <Input
                type="time"
                value={minToTime(row.opensMin)}
                onChange={(e) => setRow(i, { opensMin: timeToMin(e.target.value) })}
                className="w-auto"
                ltr
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-2">
              {t("hoursTo")}
              <Input
                type="time"
                value={minToTime(row.closesMin)}
                onChange={(e) => setRow(i, { closesMin: timeToMin(e.target.value) })}
                className="w-auto"
                ltr
              />
            </label>
            <Button
              type="button"
              variant="plain"
              size="icon"
              onClick={() => set("hours", values.hours.filter((_, j) => j !== i))}
              className="ms-auto text-danger hover:bg-danger-soft"
              aria-label={t("hoursRemove")}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        {errors.hours && (
          <p role="alert" className="text-[13px] text-danger">
            {errorFor("hours")}
          </p>
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => set("hours", [...values.hours, { weekday: 6, opensMin: 16 * 60, closesMin: 20 * 60 }])}
        >
          <Plus aria-hidden />
          {t("hoursAdd")}
        </Button>
      </fieldset>

      <div className="flex justify-end gap-2 border-t border-separator pt-4">
        <Button type="button" variant="plain" onClick={onCancel} disabled={saving}>
          {t("cancel")}
        </Button>
        <Button type="submit" loading={saving}>
          {saving ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  )
}
