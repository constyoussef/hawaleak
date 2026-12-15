"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Pencil, Plus, Trash2 } from "lucide-react"
import type { UnitKind } from "@hawaleak/types"
import { Badge, Button, Field, Input, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { createFloor, createUnit, deleteFloor, deleteUnit, updateFloor, updateUnit } from "@/lib/actions/buildings"
import { floorFromChip, floorName, missingChips, sortFloors } from "@/lib/buildings/floors"
import { parseNumber } from "@/lib/buildings/point"
import type { BlockingPlace, Floor, LinkedPlace, Unit } from "@/lib/types/buildings"
import { selectClass } from "../forms/fieldStyles"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"
import { BlockingPlaces } from "./BlockingPlaces"

const UNIT_KINDS: UnitKind[] = ["APARTMENT", "SHOP", "OFFICE", "OTHER"]

type Problem = { message: string | null; blocking: BlockingPlace[] }

function FloorForm({ buildingId, floor, onDone }: { buildingId: string; floor?: Floor; onDone: () => void }) {
  const t = useTranslations("buildings.floors")
  const tc = useTranslations("common")
  const router = useRouter()
  const toast = useToast()
  const [level, setLevel] = useState(floor ? String(floor.level) : "")
  const [labelAr, setLabelAr] = useState(floor?.labelAr ?? "")
  const [label, setLabel] = useState(floor?.label ?? "")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const [badLevel, setBadLevel] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const n = parseNumber(level)
    if (!Number.isInteger(n) || n < -5 || n > 60) return setBadLevel(true)
    setPending(true)
    setError(false)
    const body = { level: n, labelAr: labelAr.trim(), label: label.trim() }
    const result = floor ? await updateFloor(buildingId, floor.id, body) : await createFloor(buildingId, body)
    setPending(false)
    if (!result.ok) return setError(result.code === "FLOOR_EXISTS" ? t("exists") : result.message)
    toast({ title: t(floor ? "saved" : "added"), tone: "success" })
    router.refresh()
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-separator bg-surface-2 p-4" noValidate>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
        <Field label={t("level")} required helper={t("levelHint")} error={badLevel ? t("levelInvalid") : undefined}>
          <Input
            value={level}
            onChange={(e) => {
              setBadLevel(false)
              setLevel(e.target.value)
            }}
            inputMode="numeric"
            ltr
          />
        </Field>
        <Field label={t("labelAr")}>
          <Input value={labelAr} onChange={(e) => setLabelAr(e.target.value)} maxLength={40} dir="rtl" />
        </Field>
        <Field label={t("label")}>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} ltr />
        </Field>
      </div>
      {error !== false && <InlineAlert>{error ?? t("error")}</InlineAlert>}
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>
          {t(floor ? "save" : "add")}
        </Button>
        <Button type="button" variant="plain" onClick={onDone}>
          {tc("cancel")}
        </Button>
      </div>
    </form>
  )
}

function UnitForm({ buildingId, floorId, unit, onDone }: { buildingId: string; floorId: string; unit?: Unit; onDone: () => void }) {
  const t = useTranslations("buildings.units")
  const tc = useTranslations("common")
  const router = useRouter()
  const toast = useToast()
  const [label, setLabel] = useState(unit?.label ?? "")
  const [kind, setKind] = useState<UnitKind>(unit?.kind ?? "OTHER")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const [bad, setBad] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (label.trim() === "") return setBad(true)
    setPending(true)
    setError(false)
    const body = { label: label.trim(), kind }
    const result = unit ? await updateUnit(buildingId, floorId, unit.id, body) : await createUnit(buildingId, floorId, body)
    setPending(false)
    if (!result.ok) return setError(result.code === "UNIT_EXISTS" ? t("exists") : result.message)
    toast({ title: t(unit ? "saved" : "added"), tone: "success" })
    router.refresh()
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-separator bg-surface-2 p-3" noValidate>
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <Field label={t("label")} required helper={t("labelHint")} error={bad ? t("labelRequired") : undefined}>
          <Input
            value={label}
            onChange={(e) => {
              setBad(false)
              setLabel(e.target.value)
            }}
            maxLength={40}
          />
        </Field>
        <Field label={t("kind")}>
          <select value={kind} onChange={(e) => setKind(e.target.value as UnitKind)} className={selectClass}>
            {UNIT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {error !== false && <InlineAlert>{error ?? t("error")}</InlineAlert>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending}>
          {t(unit ? "save" : "add")}
        </Button>
        <Button type="button" size="sm" variant="plain" onClick={onDone}>
          {tc("cancel")}
        </Button>
      </div>
    </form>
  )
}

/** Floors by level with quick-add chips, and the units under each floor. */
export function FloorsSection({ buildingId, floors, places }: { buildingId: string; floors: Floor[]; places: LinkedPlace[] }) {
  const t = useTranslations("buildings.floors")
  const tu = useTranslations("buildings.units")
  const locale = useLocale()
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  // "floor:new" | "floor:<id>" | "unit:new:<floorId>" | "unit:<id>"
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const sorted = sortFloors(floors)
  const levelText = (level: number) => t("levelName", { level })
  const nameOf = (f: Floor) => floorName(f, locale, levelText)

  const addChip = async (key: string) => {
    const body = floorFromChip(key)
    if (!body) return
    setBusy(`chip:${key}`)
    setProblem(null)
    const result = await createFloor(buildingId, body)
    setBusy(null)
    if (!result.ok) return setProblem({ message: result.code === "FLOOR_EXISTS" ? t("exists") : result.message, blocking: [] })
    router.refresh()
  }

  const removeFloor = async (f: Floor) => {
    const ok = await confirm({ title: t("confirmDeleteTitle", { name: nameOf(f) }), description: t("confirmDelete"), confirmLabel: t("delete"), destructive: true })
    if (!ok) return
    setBusy(f.id)
    setProblem(null)
    const result = await deleteFloor(buildingId, f.id)
    setBusy(null)
    if (!result.ok) {
      const unitIds = new Set(f.units.map((u) => u.id))
      setProblem({
        message: result.code === "FLOOR_IN_USE" ? t("inUse") : result.message,
        blocking: result.conflict ? (result.places ?? places.filter((p) => p.floorId === f.id || (p.unitId && unitIds.has(p.unitId)))) : [],
      })
      return
    }
    toast({ title: t("deleted"), tone: "success" })
    router.refresh()
  }

  const removeUnit = async (f: Floor, u: Unit) => {
    const ok = await confirm({ title: tu("confirmDeleteTitle", { label: u.label }), description: tu("confirmDelete"), confirmLabel: tu("delete"), destructive: true })
    if (!ok) return
    setBusy(u.id)
    setProblem(null)
    const result = await deleteUnit(buildingId, f.id, u.id)
    setBusy(null)
    if (!result.ok) {
      setProblem({ message: result.code === "UNIT_IN_USE" ? tu("inUse") : result.message, blocking: result.conflict ? (result.places ?? places.filter((p) => p.unitId === u.id)) : [] })
      return
    }
    toast({ title: tu("deleted"), tone: "success" })
    router.refresh()
  }

  const chips = missingChips(floors)

  return (
    <div className="space-y-4">
      {problem && (
        <InlineAlert>
          {problem.message ?? t("error")}
          <BlockingPlaces places={problem.blocking} />
        </InlineAlert>
      )}

      {chips.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-ink">{t("quickAdd")}</p>
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <Button key={c.key} type="button" size="sm" variant="secondary" loading={busy === `chip:${c.key}`} onClick={() => void addChip(c.key)} title={locale === "ar" ? c.labelAr : c.label}>
                <span dir="ltr">{c.key}</span>
                <span className="text-ink-2">{locale === "ar" ? c.labelAr : c.label}</span>
              </Button>
            ))}
          </div>
        </div>
      )}

      {sorted.length === 0 && editing !== "floor:new" && <p className="text-sm text-ink-2">{t("empty")}</p>}

      <ul className="space-y-3">
        {sorted.map((f) => (
          <li key={f.id} className="rounded-md border border-separator">
            {editing === `floor:${f.id}` ? (
              <div className="p-3">
                <FloorForm buildingId={buildingId} floor={f} onDone={() => setEditing(null)} />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink">{nameOf(f)}</span>
                  <Badge tone="outline">{t("levelBadge", { level: f.level })}</Badge>
                </div>
                <div className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="plain" onClick={() => setEditing(`floor:${f.id}`)}>
                    <Pencil aria-hidden />
                    {t("edit")}
                  </Button>
                  <Button type="button" size="sm" variant="plain" loading={busy === f.id} onClick={() => void removeFloor(f)}>
                    <Trash2 aria-hidden />
                    {t("delete")}
                  </Button>
                </div>
              </div>
            )}
            <div className="space-y-2 border-t border-separator bg-surface-2/40 px-4 py-3">
              <p className="text-[13px] font-semibold text-ink-2">{tu("title")}</p>
              {f.units.length === 0 && editing !== `unit:new:${f.id}` && <p className="text-[13px] text-ink-3">{tu("empty")}</p>}
              <ul className="space-y-1.5">
                {f.units.map((u) =>
                  editing === `unit:${u.id}` ? (
                    <li key={u.id}>
                      <UnitForm buildingId={buildingId} floorId={f.id} unit={u} onDone={() => setEditing(null)} />
                    </li>
                  ) : (
                    <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2">
                        <span className="font-medium text-ink">{u.label}</span>
                        <Badge tone="neutral">{tu(`kinds.${u.kind}`)}</Badge>
                      </span>
                      <span className="flex items-center gap-1">
                        <Button type="button" size="sm" variant="plain" onClick={() => setEditing(`unit:${u.id}`)} aria-label={tu("edit")}>
                          <Pencil aria-hidden />
                        </Button>
                        <Button type="button" size="sm" variant="plain" loading={busy === u.id} onClick={() => void removeUnit(f, u)} aria-label={tu("delete")}>
                          <Trash2 aria-hidden />
                        </Button>
                      </span>
                    </li>
                  ),
                )}
              </ul>
              {editing === `unit:new:${f.id}` ? (
                <UnitForm buildingId={buildingId} floorId={f.id} onDone={() => setEditing(null)} />
              ) : (
                <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(`unit:new:${f.id}`)}>
                  <Plus aria-hidden />
                  {tu("add")}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {editing === "floor:new" ? (
        <FloorForm buildingId={buildingId} onDone={() => setEditing(null)} />
      ) : (
        <Button type="button" variant="secondary" onClick={() => setEditing("floor:new")}>
          <Plus aria-hidden />
          {t("addOther")}
        </Button>
      )}
      {dialog}
    </div>
  )
}
