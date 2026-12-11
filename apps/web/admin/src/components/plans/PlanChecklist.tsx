"use client"

import { useState, useTransition } from "react"
import { AlertTriangle, Pencil, Plus, Trash2 } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import {
  PLAN_ITEM_STATUSES,
  PLAN_METRICS,
  PLAN_NOTE_MAX,
  PLAN_OWNER_MAX,
  PLAN_SECTIONS,
  PLAN_TITLE_MAX,
  type PlanChecklist as Checklist,
  type PlanItem,
  type PlanItemStatus,
  type PlanMetric,
  type PlanSection,
} from "@hawaleak/types"
import { Button, Card, CardContent, Field, Input, Textarea, useToast } from "@hawaleak/ui"
import { selectClass } from "@/components/forms/fieldStyles"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { useConfirm } from "@/components/ui/useConfirm"
import { createPlanItem, deletePlanItem, updatePlanItem, type PlanResult } from "@/lib/actions/plan"

/** The editable "What's left" checklist, grouped by section. Writes go through server actions. */
export function PlanChecklist({ data }: { data: Checklist }) {
  const t = useTranslations("admin.plans.checklist")
  const locale = useLocale()
  const format = useFormatter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const { summary, items, today } = data
  const percent = summary.total ? Math.round((summary.done / summary.total) * 100) : 0
  const title = (i: PlanItem) => (locale === "ar" ? i.titleAr : i.titleEn)

  const run = (action: () => Promise<PlanResult>, after?: () => void) => {
    setError(null)
    startTransition(async () => {
      const res = await action()
      if (!res.ok) return setError(res.message ?? t("error"))
      after?.()
    })
  }

  const day = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
  const metricText = (i: PlanItem) => {
    const m = i.metricValue
    if (!m) return null
    const unit = (v: number) => (m.unit === "percent" ? `${format.number(v)}%` : t(`metricUnit.${m.metric}`, { count: v, n: format.number(v) }))
    const value = m.value === null ? t("noData") : unit(m.value)
    return m.target === null ? value : t("metricVsTarget", { value, target: unit(m.target) })
  }

  const onDelete = async (i: PlanItem) => {
    const ok = await confirm({
      title: t("deleteTitle"),
      description: title(i),
      confirmLabel: t("delete"),
      destructive: true,
    })
    if (ok) run(() => deletePlanItem(i.id), () => toast({ title: t("deleted"), tone: "success" }))
  }

  return (
    <section aria-labelledby="plan-left" className="mb-10 space-y-4">
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="plan-left" className="text-xl font-bold text-ink">
          {t("title")}
        </h2>
        <Button variant="secondary" size="sm" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          <Plus aria-hidden />
          {t("add")}
        </Button>
      </div>

      <Card>
        <CardContent className="space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <p id="plan-progress" className="text-base font-bold text-ink">
              {t("progress", { done: summary.done, total: summary.total })}
            </p>
            <span className="text-lg font-bold tabular-nums text-ink">{percent}%</span>
          </div>
          <div
            role="progressbar"
            aria-labelledby="plan-progress"
            aria-valuenow={summary.done}
            aria-valuemin={0}
            aria-valuemax={summary.total}
            className="h-2.5 overflow-hidden rounded-pill bg-surface-2"
          >
            <div className="h-full rounded-pill bg-open" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-sm text-ink-2">{t("counts", { left: summary.total - summary.done, inProgress: summary.inProgress, overdue: summary.overdue })}</p>
        </CardContent>
      </Card>

      {error && <InlineAlert>{error}</InlineAlert>}

      {adding && (
        <AddForm
          disabled={pending}
          onSubmit={(input) =>
            run(
              () => createPlanItem(input),
              () => {
                setAdding(false)
                toast({ title: t("added"), tone: "success" })
              },
            )
          }
          onCancel={() => setAdding(false)}
        />
      )}

      {PLAN_SECTIONS.map((section) => {
        const rows = items.filter((i) => i.section === section)
        if (rows.length === 0) return null
        return (
          <div key={section} className="space-y-2">
            <h3 className="text-base font-bold text-ink-2">{t(`sections.${section}`)}</h3>
            <ul className="space-y-2">
              {rows.map((i) => {
                const overdue = i.status !== "DONE" && i.dueDate !== null && i.dueDate < today
                const metric = metricText(i)
                return (
                  <li key={i.id} className="rounded-lg border border-separator bg-surface p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className={`font-semibold text-ink ${i.status === "DONE" ? "line-through decoration-ink-3" : ""}`}>{title(i)}</p>
                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
                          {i.owner && <span>{t("ownerValue", { owner: i.owner })}</span>}
                          {i.dueDate && (
                            <span>
                              {t("dueValue", { date: day(i.dueDate) })}
                              {overdue && (
                                <strong className="ms-2 inline-flex items-center gap-1 text-danger">
                                  <AlertTriangle aria-hidden className="size-3.5" />
                                  {t("overdue")}
                                </strong>
                              )}
                            </span>
                          )}
                          {metric && <span className="font-medium text-ink">{t("liveValue", { value: metric })}</span>}
                        </p>
                        {i.note && editing !== i.id && (
                          <p className="whitespace-pre-line text-sm text-ink-2" dir="auto">
                            {i.note}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={t("statusFor", { title: title(i) })}
                          value={i.status}
                          disabled={pending}
                          onChange={(e) => run(() => updatePlanItem(i.id, { status: e.target.value as PlanItemStatus }))}
                          className={`${selectClass} h-9 w-auto`}
                        >
                          {PLAN_ITEM_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {t(`status.${s}`)}
                            </option>
                          ))}
                        </select>
                        <Button variant="plain" size="sm" onClick={() => setEditing(editing === i.id ? null : i.id)} aria-expanded={editing === i.id}>
                          <Pencil aria-hidden />
                          {t("edit")}
                        </Button>
                        <Button variant="plain" size="sm" disabled={pending} onClick={() => onDelete(i)} aria-label={t("deleteFor", { title: title(i) })}>
                          <Trash2 aria-hidden />
                          {t("delete")}
                        </Button>
                      </div>
                    </div>
                    {editing === i.id && (
                      <EditForm
                        item={i}
                        disabled={pending}
                        onSave={(patch) => run(() => updatePlanItem(i.id, patch), () => setEditing(null))}
                        onCancel={() => setEditing(null)}
                      />
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

function EditForm({
  item,
  disabled,
  onSave,
  onCancel,
}: {
  item: PlanItem
  disabled: boolean
  onSave: (patch: { owner: string | null; dueDate: string | null; note: string | null }) => void
  onCancel: () => void
}) {
  const t = useTranslations("admin.plans.checklist")
  const [owner, setOwner] = useState(item.owner ?? "")
  const [dueDate, setDueDate] = useState(item.dueDate ?? "")
  const [note, setNote] = useState(item.note ?? "")
  return (
    <div className="mt-3 grid gap-3 border-t border-separator pt-3 sm:grid-cols-2">
      <Field label={t("owner")}>
        <Input value={owner} onChange={(e) => setOwner(e.target.value)} maxLength={PLAN_OWNER_MAX} />
      </Field>
      <Field label={t("due")}>
        <Input type="date" ltr value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      <Field label={t("note")} className="sm:col-span-2">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={PLAN_NOTE_MAX} rows={3} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button size="sm" disabled={disabled} onClick={() => onSave({ owner: owner.trim() || null, dueDate: dueDate || null, note: note.trim() || null })}>
          {t("save")}
        </Button>
        <Button size="sm" variant="plain" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  )
}

function AddForm({
  disabled,
  onSubmit,
  onCancel,
}: {
  disabled: boolean
  onSubmit: (input: {
    section: PlanSection
    titleAr: string
    titleEn: string
    owner: string | null
    dueDate: string | null
    note: string | null
    metric: PlanMetric | null
  }) => void
  onCancel: () => void
}) {
  const t = useTranslations("admin.plans.checklist")
  const [section, setSection] = useState<PlanSection>("FIELD")
  const [titleAr, setTitleAr] = useState("")
  const [titleEn, setTitleEn] = useState("")
  const [owner, setOwner] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [note, setNote] = useState("")
  const [metric, setMetric] = useState<PlanMetric | "">("")
  const valid = titleAr.trim() !== "" && titleEn.trim() !== ""
  return (
    <form
      className="grid gap-3 rounded-lg border border-separator bg-surface p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ section, titleAr: titleAr.trim(), titleEn: titleEn.trim(), owner: owner.trim() || null, dueDate: dueDate || null, note: note.trim() || null, metric: metric || null })
      }}
    >
      <Field label={t("titleAr")} required>
        <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} maxLength={PLAN_TITLE_MAX} dir="rtl" />
      </Field>
      <Field label={t("titleEn")} required>
        <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} maxLength={PLAN_TITLE_MAX} dir="ltr" />
      </Field>
      <Field label={t("section")}>
        <select value={section} onChange={(e) => setSection(e.target.value as PlanSection)} className={selectClass}>
          {PLAN_SECTIONS.map((s) => (
            <option key={s} value={s}>
              {t(`sections.${s}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("metricLabel")}>
        <select value={metric} onChange={(e) => setMetric(e.target.value as PlanMetric | "")} className={selectClass}>
          <option value="">{t("metricNone")}</option>
          {PLAN_METRICS.map((m) => (
            <option key={m} value={m}>
              {t(`metrics.${m}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("owner")}>
        <Input value={owner} onChange={(e) => setOwner(e.target.value)} maxLength={PLAN_OWNER_MAX} />
      </Field>
      <Field label={t("due")}>
        <Input type="date" ltr value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      <Field label={t("note")} className="sm:col-span-2">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={PLAN_NOTE_MAX} rows={2} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={disabled || !valid}>
          {t("create")}
        </Button>
        <Button type="button" size="sm" variant="plain" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  )
}
