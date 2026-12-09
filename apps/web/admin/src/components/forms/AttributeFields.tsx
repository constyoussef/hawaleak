"use client"

import { Controller, useFormContext } from "react-hook-form"
import { useLocale, useTranslations } from "next-intl"
import type { AttributeDefinition, AttributeOption, AttributeValue, PlaceAttributes } from "@hawaleak/types"
import { Label } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { checkboxClass, inputClass, selectClass } from "./fieldStyles"

/**
 * A category's attribute fields, built from its definitions (M1.2). Values
 * live under `attributes.<key>` in the surrounding <FormProvider>. The API
 * validates them again; these inputs only offer valid choices.
 */

type Names = { labelAr: string; labelEn: string }

function useLabel() {
  const locale = useLocale()
  return (x: Names) => (locale === "ar" ? x.labelAr : x.labelEn)
}

const fieldId = (key: string) => `attr-${key}`

function FieldLabel({ def }: { def: AttributeDefinition }) {
  const label = useLabel()
  return (
    <Label htmlFor={fieldId(def.key)}>
      {label(def)}
      {def.unit ? <span className="ms-1 font-normal text-ink-2">({def.unit})</span> : null}
    </Label>
  )
}

/** Stored values that aren't options (migrated free text) stay visible and selectable. */
function withLegacy(options: AttributeOption[], stored: unknown): { value: string; legacy: boolean; option?: AttributeOption }[] {
  const known = options.map((o) => ({ value: o.value, legacy: false, option: o }))
  const values = Array.isArray(stored) ? stored : typeof stored === "string" && stored ? [stored] : []
  const extra = values
    .filter((v): v is string => typeof v === "string" && !options.some((o) => o.value === v))
    .map((v) => ({ value: v, legacy: true }))
  return [...known, ...extra]
}

function AttributeField({ def, stored }: { def: AttributeDefinition; stored: unknown }) {
  const t = useTranslations("forms")
  const label = useLabel()
  const { register, control } = useFormContext()
  const name = `attributes.${def.key}`
  const id = fieldId(def.key)

  switch (def.type) {
    case "BOOL":
      return (
        <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-1 text-[15px] font-medium text-ink hover:bg-surface-2/60">
          <input id={id} type="checkbox" {...register(name)} className={checkboxClass} />
          {label(def)}
        </label>
      )
    case "TEXT":
      return (
        <div className="flex flex-col gap-1.5">
          <FieldLabel def={def} />
          <input id={id} {...register(name)} maxLength={200} className={inputClass} />
        </div>
      )
    case "NUMBER":
      return (
        <div className="flex flex-col gap-1.5">
          <FieldLabel def={def} />
          <input
            id={id}
            type="number"
            min={0}
            step="any"
            dir="ltr"
            inputMode="decimal"
            {...register(name)}
            className={cn(inputClass, "text-start")}
          />
        </div>
      )
    case "CHOICE":
      return (
        <div className="flex flex-col gap-1.5">
          <FieldLabel def={def} />
          <select id={id} {...register(name)} className={selectClass}>
            <option value="">{t("choose")}</option>
            {withLegacy(def.options, stored).map((o) => (
              <option key={o.value} value={o.value}>
                {o.option ? label(o.option) : t("legacyValue", { value: o.value })}
              </option>
            ))}
          </select>
        </div>
      )
    case "MULTI_CHOICE":
      return (
        <fieldset className="flex flex-col gap-2 md:col-span-2">
          <legend className="mb-2 text-sm font-semibold text-ink">{label(def)}</legend>
          <Controller
            control={control}
            name={name}
            render={({ field }) => {
              const selected: string[] = Array.isArray(field.value) ? field.value : []
              return (
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {withLegacy(def.options, stored).map((o) => {
                    const checked = selected.includes(o.value)
                    return (
                      <label
                        key={o.value}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm border px-3 py-2 text-sm transition-colors",
                          checked ? "border-brand-text/40 bg-brand-soft text-ink" : "border-separator bg-surface text-ink hover:bg-surface-2",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            field.onChange(e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))
                          }
                          className={checkboxClass}
                        />
                        <span>{o.option ? label(o.option) : t("legacyValue", { value: o.value })}</span>
                      </label>
                    )
                  })}
                </div>
              )
            }}
          />
        </fieldset>
      )
  }
}

/** Every attribute of the category, choices and text first, then the yes/no ones grouped. */
export function AttributeFields({
  definitions,
  stored = {},
}: {
  definitions: AttributeDefinition[]
  /** The place's saved values, so legacy values that aren't options stay visible. */
  stored?: PlaceAttributes
}) {
  const t = useTranslations("forms")
  if (definitions.length === 0) return <p className="text-sm text-ink-2">{t("noAttributes")}</p>
  const sorted = [...definitions].sort((a, b) => a.sort - b.sort)
  const bools = sorted.filter((d) => d.type === "BOOL")
  const others = sorted.filter((d) => d.type !== "BOOL")
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {others.map((d) => (
        <AttributeField key={d.key} def={d} stored={stored[d.key]} />
      ))}
      {bools.length > 0 && (
        <div className="space-y-0.5 md:col-span-2 md:grid md:grid-cols-2 md:gap-x-4 md:space-y-0">
          {bools.map((d) => (
            <AttributeField key={d.key} def={d} stored={stored[d.key]} />
          ))}
        </div>
      )}
    </div>
  )
}

// --- Form state <-> API values -------------------------------------------

type FormValue = string | boolean | string[] | number | null | undefined

/** API values -> form state: every definition gets an input-friendly value. */
export function attributesToForm(definitions: AttributeDefinition[], stored: PlaceAttributes = {}): Record<string, FormValue> {
  const out: Record<string, FormValue> = {}
  for (const d of definitions) {
    const v = stored[d.key]
    if (d.type === "BOOL") out[d.key] = v === true
    else if (d.type === "MULTI_CHOICE") out[d.key] = Array.isArray(v) ? v : []
    else if (d.type === "NUMBER") out[d.key] = typeof v === "number" ? String(v) : ""
    else out[d.key] = typeof v === "string" ? v : ""
  }
  return out
}

function normalize(def: AttributeDefinition, v: FormValue): AttributeValue | null {
  if (def.type === "BOOL") return v === true
  if (def.type === "MULTI_CHOICE") return Array.isArray(v) && v.length > 0 ? v : null
  if (def.type === "NUMBER") {
    if (v === "" || v === null || v === undefined) return null
    const n = typeof v === "number" ? v : Number(v)
    return Number.isFinite(n) ? n : null
  }
  if (typeof v !== "string") return null
  const text = v.trim()
  return text ? text : null
}

const same = (a: AttributeValue | null, b: AttributeValue | null) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The `attributes` to send: only what changed (null clears). Unchanged
 * values aren't resent, so a legacy value that isn't an option survives a
 * save untouched. After a category change everything set is sent.
 */
export function attributesPayload(
  definitions: AttributeDefinition[],
  stored: PlaceAttributes,
  values: Record<string, FormValue> | undefined,
  categoryChanged: boolean,
): Record<string, AttributeValue | null> {
  const out: Record<string, AttributeValue | null> = {}
  for (const def of definitions) {
    const next = normalize(def, values?.[def.key])
    if (categoryChanged) {
      if (next !== null && !(def.type === "BOOL" && next === false)) out[def.key] = next
      continue
    }
    const before = def.type === "BOOL" ? stored[def.key] === true : normalize(def, stored[def.key] as FormValue)
    if (!same(before, next)) out[def.key] = next
  }
  return out
}
