"use client"

import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import type { Category, PlaceAttributes } from "@hawaleak/types"
import { Button, Label } from "@hawaleak/ui"
import { placeSchema, type PlaceFormData } from "@/lib/validations/shared.schema"
import { CategoryBadge, CategoryIcon, useCategoryName } from "../categories/CategoryBadge"
import { FormSection } from "../ui/FormSection"
import { useConfirm } from "../ui/useConfirm"
import { AttributeFields, attributesPayload, attributesToForm } from "./AttributeFields"
import { selectClass } from "./fieldStyles"
import { LocationState } from "./shared/LocationState"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"

export interface PlaceFormProps {
  categories: Category[]
  /** The place's category (create: the chosen one). */
  categoryId: string
  /** Edit only: the saved place (shared fields + `attributes`). */
  place?: Record<string, unknown>
  /** Edit only: the place has doctors (moving to a category without doctors hides them). */
  hasDoctors?: boolean
  onSubmit: (payload: Record<string, unknown>) => Promise<void>
  isLoading?: boolean
}

/**
 * The one place form (M1.2): shared fields, then the category's attribute
 * fields built from its definitions. On edit the category can change, after
 * a confirmation that lists the values the new category doesn't have.
 */
export function PlaceForm({ categories, categoryId: initialCategoryId, place, hasDoctors, onSubmit, isLoading = false }: PlaceFormProps) {
  const t = useTranslations("forms")
  const name = useCategoryName()
  const { confirm, dialog } = useConfirm()
  const isEdit = Boolean(place)
  const stored = (place?.attributes ?? {}) as PlaceAttributes
  const [categoryId, setCategoryId] = useState(initialCategoryId)
  const category = categories.find((c) => c.id === categoryId)
  const definitions = category?.attributes ?? []

  const { attributes: _ignored, category: _category, ...shared } = place ?? {}
  const form = useForm<PlaceFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(placeSchema) as never,
    defaultValues: {
      acceptsCards: false,
      hasDelivery: false,
      ...(shared as Partial<PlaceFormData>),
      attributes: attributesToForm(definitions, stored),
    },
  })
  const hasErrors = Object.keys(form.formState.errors).length > 0

  const changeCategory = async (nextId: string) => {
    const next = categories.find((c) => c.id === nextId)
    if (!next || nextId === categoryId) return
    const kept = new Set(next.attributes.map((d) => d.key))
    const labelOf = (key: string) => {
      const def = category?.attributes.find((d) => d.key === key)
      return def ? name({ nameAr: def.labelAr, nameEn: def.labelEn }) : key
    }
    const dropped = Object.entries(stored)
      .filter(([key, v]) => !kept.has(key) && v !== false && !(Array.isArray(v) && v.length === 0))
      .map(([key]) => labelOf(key))
    const lines = [
      dropped.length > 0 ? t("moveCategory.dropped", { fields: dropped.join("، ") }) : t("moveCategory.nothingDropped"),
      ...(hasDoctors && !next.supportsDoctors ? [t("moveCategory.doctorsHidden")] : []),
    ]
    const ok = await confirm({
      title: t("moveCategory.title", { name: name(next) }),
      description: lines.join(" "),
      confirmLabel: t("moveCategory.confirm"),
    })
    if (!ok) return
    setCategoryId(nextId)
    // Same keys keep their values; the rest start empty.
    form.setValue("attributes", attributesToForm(next.attributes, { ...stored, ...currentValues(next.attributes) }))
  }

  /** Values typed so far that the next category also defines (as API values). */
  const currentValues = (nextDefs: Category["attributes"]): PlaceAttributes => {
    const now = attributesPayload(definitions, {}, form.getValues("attributes") as never, true)
    const out: PlaceAttributes = {}
    for (const d of nextDefs) {
      const v = now[d.key]
      if (v !== undefined && v !== null) out[d.key] = v
    }
    return out
  }

  const submit = async (data: PlaceFormData) => {
    const { attributes, ...rest } = data
    const categoryChanged = categoryId !== initialCategoryId
    await onSubmit({
      ...rest,
      ...((!isEdit || categoryChanged) && { categoryId }),
      attributes: attributesPayload(definitions, stored, attributes as never, !isEdit || categoryChanged),
    })
  }

  const categoryField = (
    <div className="flex flex-col gap-1.5">
      {isEdit ? (
        <>
          <Label htmlFor="categoryId">{t("fields.category")}</Label>
          <select
            id="categoryId"
            value={categoryId}
            onChange={(e) => void changeCategory(e.target.value)}
            className={selectClass}
          >
            {/* An inactive category isn't in the list; keep it selectable as the current value. */}
            {!category && <option value={categoryId}>{String((place?.category as { nameAr?: string })?.nameAr ?? categoryId)}</option>}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {name(c)}
              </option>
            ))}
          </select>
        </>
      ) : (
        <>
          {/* Chosen before the form opens; change it from the page header. */}
          <span className="text-sm font-semibold text-ink">{t("fields.category")}</span>
          <div className="flex h-11 items-center">
            <CategoryBadge category={category} />
          </div>
        </>
      )}
    </div>
  )

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
        <SharedPlaceFields categoryField={categoryField} locationState={place ? <LocationState place={place} /> : undefined} />

        {category && (
          <FormSection
            title={t("sections.category", { name: name(category) })}
            icon={<CategoryIcon category={category} className="size-7 rounded-xs [&_svg]:size-4" />}
          >
            <AttributeFields key={category.id} definitions={definitions} stored={stored} />
          </FormSection>
        )}

        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-separator bg-surface/95 p-3 shadow-overlay backdrop-blur sm:p-4">
          {hasErrors && (
            <p role="alert" className="me-auto text-sm font-medium text-danger">
              {t("errors.fixBelow")}
            </p>
          )}
          <Button type="submit" loading={isLoading} className="min-w-32">
            {isLoading ? t("saving") : t("save")}
          </Button>
        </div>
      </form>
      {dialog}
    </FormProvider>
  )
}
