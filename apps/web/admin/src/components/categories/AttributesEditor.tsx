"use client"

import { useState } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import type { AdminAttributeDefinition, AttributeType } from "@hawaleak/types"
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { addAttribute, updateAttribute } from "@/lib/actions/categories"
import { checkboxClass, selectClass } from "../forms/fieldStyles"
import { InlineAlert } from "../ui/InlineAlert"
import { splitKeywords } from "./CategoryForm"

const TYPES: AttributeType[] = ["BOOL", "CHOICE", "MULTI_CHOICE", "NUMBER", "TEXT"]
const hasOptions = (type: AttributeType) => type === "CHOICE" || type === "MULTI_CHOICE"

/** Same rules as the API's DTO. */
const KEY = /^[a-z][a-zA-Z0-9]{0,39}$/
const OPTION_VALUE = /^[a-zA-Z0-9_-]{1,40}$/

type OptionDraft = { value: string; labelAr: string; labelEn: string; keywords: string; saved: boolean }
type Draft = {
  key: string
  type: AttributeType
  labelAr: string
  labelEn: string
  unit: string
  filterable: boolean
  showOnCard: boolean
  sort: string
  active: boolean
  options: OptionDraft[]
}

function draftOf(def?: AdminAttributeDefinition, nextSort = 0): Draft {
  return {
    key: def?.key ?? "",
    type: def?.type ?? "BOOL",
    labelAr: def?.labelAr ?? "",
    labelEn: def?.labelEn ?? "",
    unit: def?.unit ?? "",
    filterable: def?.filterable ?? false,
    showOnCard: def?.showOnCard ?? false,
    sort: String(def?.sort ?? nextSort),
    active: def?.active ?? true,
    options: (def?.options ?? []).map((o) => ({ ...o, keywords: o.keywords.join("، "), saved: true })),
  }
}

/** Checks the API would make anyway, as translation keys, so the dialog can say what to fix. */
function problems(d: Draft, isNew: boolean): string[] {
  const out: string[] = []
  if (isNew && !KEY.test(d.key)) out.push("keyInvalid")
  if (!d.labelAr.trim() || !d.labelEn.trim()) out.push("labelsRequired")
  if (hasOptions(d.type)) {
    if (d.options.length === 0) out.push("optionsRequired")
    if (d.options.some((o) => !OPTION_VALUE.test(o.value))) out.push("optionValueInvalid")
    if (d.options.some((o) => !o.labelAr.trim() || !o.labelEn.trim())) out.push("optionLabelsRequired")
    if (new Set(d.options.map((o) => o.value)).size !== d.options.length) out.push("optionValueDuplicate")
  }
  return out
}

function AttributeDialog({
  categoryId,
  def,
  nextSort,
  open,
  onOpenChange,
}: {
  categoryId: string
  def?: AdminAttributeDefinition
  nextSort: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("admin.categories.attributes")
  const tCommon = useTranslations("common")
  const router = useRouter()
  const toast = useToast()
  const isNew = !def
  const [draft, setDraft] = useState<Draft>(() => draftOf(def, nextSort))
  const [shown, setShown] = useState<string[]>([])
  const [error, setError] = useState<string | null | false>(false)
  const [pending, setPending] = useState(false)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setOption = (i: number, patch: Partial<OptionDraft>) =>
    set("options", draft.options.map((o, j) => (j === i ? { ...o, ...patch } : o)))

  const save = async () => {
    const found = problems(draft, isNew)
    setShown(found)
    if (found.length > 0) return
    setPending(true)
    setError(false)
    const body = {
      labelAr: draft.labelAr.trim(),
      labelEn: draft.labelEn.trim(),
      unit: draft.type === "NUMBER" ? draft.unit.trim() || undefined : undefined,
      filterable: draft.filterable,
      showOnCard: draft.showOnCard,
      sort: Math.max(0, Math.trunc(Number(draft.sort) || 0)),
      options: hasOptions(draft.type)
        ? draft.options.map((o) => ({
            value: o.value,
            labelAr: o.labelAr.trim(),
            labelEn: o.labelEn.trim(),
            keywords: splitKeywords(o.keywords),
          }))
        : [],
      ...(isNew ? { key: draft.key, type: draft.type } : { active: draft.active, ...(draft.type !== def.type && { type: draft.type }) }),
    }
    const result = def ? await updateAttribute(categoryId, def.id, body) : await addAttribute(categoryId, body)
    setPending(false)
    if (!result.ok) {
      setError(result.conflict && isNew ? t("keyTaken") : result.conflict ? t("typeLocked") : result.message)
      return
    }
    toast({ title: t(isNew ? "added" : "saved"), tone: "success" })
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={tCommon("close")} className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? t("addTitle") : t("editTitle", { key: draft.key })}</DialogTitle>
          <DialogDescription>{isNew ? t("addHint") : t("editHint")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <Field label={t("labelAr")} required>
            <Input value={draft.labelAr} onChange={(e) => set("labelAr", e.target.value)} maxLength={80} dir="rtl" />
          </Field>
          <Field label={t("labelEn")} required>
            <Input value={draft.labelEn} onChange={(e) => set("labelEn", e.target.value)} maxLength={80} ltr />
          </Field>
          <Field label={t("key")} required={isNew} helper={isNew ? t("keyHint") : t("keyFixed")}>
            <Input value={draft.key} onChange={(e) => set("key", e.target.value)} disabled={!isNew} maxLength={40} ltr />
          </Field>
          <Field label={t("type")} helper={isNew ? undefined : t("typeHint")}>
            <select value={draft.type} onChange={(e) => set("type", e.target.value as AttributeType)} className={selectClass}>
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`types.${type}`)}
                </option>
              ))}
            </select>
          </Field>
          {draft.type === "NUMBER" && (
            <Field label={t("unit")} helper={t("unitHint")}>
              <Input value={draft.unit} onChange={(e) => set("unit", e.target.value)} maxLength={20} />
            </Field>
          )}
          <Field label={t("sort")}>
            <Input type="number" min={0} step={1} value={draft.sort} onChange={(e) => set("sort", e.target.value)} ltr />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
          {(["filterable", "showOnCard", ...(isNew ? [] : ["active"])] as const).map((flag) => (
            <label key={flag} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-sm px-1 py-2 text-[15px] font-medium text-ink hover:bg-surface-2/60">
              <input
                type="checkbox"
                checked={draft[flag as "filterable" | "showOnCard" | "active"]}
                onChange={(e) => set(flag as "filterable" | "showOnCard" | "active", e.target.checked)}
                className={`${checkboxClass} mt-1`}
              />
              <span>
                {t(flag as Parameters<typeof t>[0])}
                <span className="block text-[13px] font-normal text-ink-2">
                  {t(`${flag}Hint` as Parameters<typeof t>[0])}
                </span>
              </span>
            </label>
          ))}
        </div>

        {hasOptions(draft.type) && (
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-semibold text-ink">{t("options")}</legend>
            <p className="text-[13px] leading-5 text-ink-2">{t("optionsHint")}</p>
            {draft.options.map((o, i) => (
              <div key={i} className="grid grid-cols-1 gap-2 rounded-md border border-separator p-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                <Input
                  aria-label={t("optionValue")}
                  placeholder={t("optionValue")}
                  value={o.value}
                  onChange={(e) => setOption(i, { value: e.target.value })}
                  disabled={o.saved}
                  maxLength={40}
                  ltr
                />
                <Input aria-label={t("labelAr")} placeholder={t("labelAr")} value={o.labelAr} onChange={(e) => setOption(i, { labelAr: e.target.value })} maxLength={80} dir="rtl" />
                <Input aria-label={t("labelEn")} placeholder={t("labelEn")} value={o.labelEn} onChange={(e) => setOption(i, { labelEn: e.target.value })} maxLength={80} ltr />
                <Button
                  type="button"
                  variant="plain"
                  size="icon"
                  aria-label={t("removeOption", { value: o.value || i + 1 })}
                  onClick={() => set("options", draft.options.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden />
                </Button>
                <Input
                  aria-label={t("optionKeywords")}
                  placeholder={t("optionKeywords")}
                  value={o.keywords}
                  onChange={(e) => setOption(i, { keywords: e.target.value })}
                  className="md:col-span-3"
                />
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => set("options", [...draft.options, { value: "", labelAr: "", labelEn: "", keywords: "", saved: false }])}
            >
              <Plus aria-hidden />
              {t("addOption")}
            </Button>
          </fieldset>
        )}

        {shown.length > 0 && (
          <InlineAlert>{shown.map((p) => t(`problems.${p}` as Parameters<typeof t>[0])).join(" ")}</InlineAlert>
        )}
        {error !== false && <InlineAlert>{error ?? t("error")}</InlineAlert>}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" onClick={save} loading={pending}>
            {pending ? t("saving") : t(isNew ? "add" : "save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A category's attribute definitions, inactive included, with add and edit. */
export function AttributesEditor({ categoryId, attributes }: { categoryId: string; attributes: AdminAttributeDefinition[] }) {
  const t = useTranslations("admin.categories.attributes")
  const locale = useLocale()
  // Which dialog is open: "new", an attribute id, or none. Keyed so each opening starts fresh.
  const [open, setOpen] = useState<string | null>(null)
  const [opening, setOpening] = useState(0)
  const sorted = [...attributes].sort((a, b) => a.sort - b.sort)
  const nextSort = sorted.length > 0 ? sorted[sorted.length - 1].sort + 1 : 0
  const show = (id: string) => {
    setOpening((n) => n + 1)
    setOpen(id)
  }

  return (
    <section aria-labelledby="attributes-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="attributes-title" className="text-lg font-bold text-ink">
            {t("title", { count: attributes.length })}
          </h2>
          <p className="text-sm text-ink-2">{t("subtitle")}</p>
        </div>
        <Button type="button" onClick={() => show("new")}>
          <Plus aria-hidden />
          {t("add")}
        </Button>
      </div>

      {sorted.length === 0 ? (
        <EmptyState title={t("empty")} description={t("emptyHint")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("label")}</TableHead>
              <TableHead>{t("type")}</TableHead>
              <TableHead>{t("flags")}</TableHead>
              <TableHead className="w-16">
                <span className="sr-only">{t("edit")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((def) => {
              const label = locale === "ar" ? def.labelAr : def.labelEn
              return (
                <TableRow key={def.id} className={def.active ? undefined : "text-ink-2"}>
                  <TableCell className="min-w-48">
                    <span className="font-semibold">{label}</span>
                    <span dir="ltr" className="block font-mono text-[13px] text-ink-2">
                      {def.key}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {t(`types.${def.type}`)}
                    {hasOptions(def.type) && <span className="text-ink-2"> · {t("optionCount", { count: def.options.length })}</span>}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1.5">
                      {!def.active && <Badge tone="neutral">{t("inactive")}</Badge>}
                      {def.filterable && <Badge tone="info">{t("filterable")}</Badge>}
                      {def.showOnCard && <Badge tone="brand">{t("showOnCard")}</Badge>}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button type="button" variant="plain" size="icon" aria-label={`${t("edit")}: ${label}`} onClick={() => show(def.id)}>
                      <Pencil aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      {open && (
        <AttributeDialog
          key={`${open}-${opening}`}
          categoryId={categoryId}
          def={attributes.find((a) => a.id === open)}
          nextSort={nextSort}
          open
          onOpenChange={(next) => !next && setOpen(null)}
        />
      )}
    </section>
  )
}
