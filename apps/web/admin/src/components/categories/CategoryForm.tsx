"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import type { AdminCategory, CategoryColorKey } from "@hawaleak/types"
import { Button, Field, Input, Textarea, useToast } from "@hawaleak/ui"
import { cn } from "@hawaleak/utils"
import { useRouter } from "@/i18n/navigation"
import { createCategory, updateCategory } from "@/lib/actions/categories"
import { checkboxClass } from "../forms/fieldStyles"
import { InlineAlert } from "../ui/InlineAlert"
import { CategoryIcon } from "./CategoryBadge"
import { CATEGORY_ICON_NAMES, CATEGORY_TINTS, COLOR_KEYS, iconFor } from "./visuals"

/** Same rules as the API's DTO, so most mistakes are caught before sending. */
const SLUG = /^[a-z][a-z0-9-]{1,39}$/

export const splitKeywords = (text: string) =>
  [...new Set(text.split(/[,،\n]/).map((k) => k.trim()).filter(Boolean))]

type Draft = {
  slug: string
  nameAr: string
  nameEn: string
  pluralAr: string
  pluralEn: string
  icon: string
  colorKey: CategoryColorKey
  sort: string
  keywords: string
  supportsDoctors: boolean
  active: boolean
}

function draftOf(c?: AdminCategory): Draft {
  return {
    slug: c?.slug ?? "",
    nameAr: c?.nameAr ?? "",
    nameEn: c?.nameEn ?? "",
    pluralAr: c?.pluralAr ?? "",
    pluralEn: c?.pluralEn ?? "",
    icon: c?.icon ?? "storefront",
    colorKey: c?.colorKey ?? "teal",
    sort: String(c?.sort ?? 100),
    keywords: (c?.keywords ?? []).join("، "),
    supportsDoctors: c?.supportsDoctors ?? false,
    active: c?.active ?? true,
  }
}

/** Create (no `category`) or edit a category's own fields. Attributes are edited separately. */
export function CategoryForm({ category }: { category?: AdminCategory }) {
  const t = useTranslations("admin.categories.form")
  const locale = useLocale()
  const router = useRouter()
  const toast = useToast()
  const isEdit = Boolean(category)
  const [draft, setDraft] = useState<Draft>(() => draftOf(category))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const [slugError, setSlugError] = useState(false)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isEdit && !SLUG.test(draft.slug)) {
      setSlugError(true)
      return
    }
    setSlugError(false)
    setPending(true)
    setError(false)
    const body = {
      nameAr: draft.nameAr.trim(),
      nameEn: draft.nameEn.trim(),
      pluralAr: draft.pluralAr.trim(),
      pluralEn: draft.pluralEn.trim(),
      icon: draft.icon,
      colorKey: draft.colorKey,
      sort: Math.max(0, Math.trunc(Number(draft.sort) || 0)),
      keywords: splitKeywords(draft.keywords),
      supportsDoctors: draft.supportsDoctors,
      ...(isEdit ? { active: draft.active } : { slug: draft.slug }),
    }
    const result = category ? await updateCategory(category.id, body) : await createCategory(body)
    setPending(false)
    if (!result.ok) {
      setError(result.conflict && !isEdit ? t("slugTaken") : result.message)
      return
    }
    toast({ title: t(isEdit ? "saved" : "created"), tone: "success" })
    if (!isEdit) router.push(`/categories/${result.id}`)
    else router.refresh()
  }

  const preview = { icon: draft.icon, colorKey: draft.colorKey }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Field label={t("nameAr")} required>
          <Input value={draft.nameAr} onChange={(e) => set("nameAr", e.target.value)} required maxLength={60} dir="rtl" />
        </Field>
        <Field label={t("nameEn")} required>
          <Input value={draft.nameEn} onChange={(e) => set("nameEn", e.target.value)} required maxLength={60} ltr />
        </Field>
        <Field label={t("pluralAr")} required helper={t("pluralHint")}>
          <Input value={draft.pluralAr} onChange={(e) => set("pluralAr", e.target.value)} required maxLength={60} dir="rtl" />
        </Field>
        <Field label={t("pluralEn")} required>
          <Input value={draft.pluralEn} onChange={(e) => set("pluralEn", e.target.value)} required maxLength={60} ltr />
        </Field>
        {isEdit ? (
          <Field label={t("slug")} helper={t("slugFixed")}>
            <Input value={draft.slug} readOnly disabled ltr />
          </Field>
        ) : (
          <Field label={t("slug")} required helper={t("slugHint")} error={slugError ? t("slugInvalid") : undefined}>
            <Input
              value={draft.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase())}
              required
              maxLength={40}
              ltr
              aria-invalid={slugError || undefined}
            />
          </Field>
        )}
        <Field label={t("sort")} helper={t("sortHint")}>
          <Input type="number" min={0} step={1} value={draft.sort} onChange={(e) => set("sort", e.target.value)} ltr />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">{t("color")}</legend>
        <div className="flex flex-wrap gap-2">
          {COLOR_KEYS.map((key) => (
            <label key={key} className="cursor-pointer">
              <input
                type="radio"
                name="colorKey"
                value={key}
                checked={draft.colorKey === key}
                onChange={() => set("colorKey", key)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "flex h-11 items-center gap-2 rounded-sm border border-separator px-3 text-sm text-ink peer-checked:border-brand-text peer-checked:bg-brand-soft peer-focus-visible:ring-2 peer-focus-visible:ring-brand",
                )}
              >
                <span aria-hidden className={cn("size-4 rounded-full", CATEGORY_TINTS[key].swatch)} />
                {t(`colors.${key}`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
          {t("icon")}
          <CategoryIcon category={preview} className="size-7 rounded-xs [&_svg]:size-4" />
        </legend>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 lg:grid-cols-[repeat(15,minmax(0,1fr))]">
          {CATEGORY_ICON_NAMES.map((name) => {
            const Icon = iconFor(name)
            return (
              <label key={name} className="cursor-pointer" title={name}>
                <input
                  type="radio"
                  name="icon"
                  value={name}
                  checked={draft.icon === name}
                  onChange={() => set("icon", name)}
                  className="peer sr-only"
                  aria-label={name}
                />
                <span className="flex size-11 items-center justify-center rounded-sm border border-separator text-ink-2 hover:bg-surface-2 peer-checked:border-brand-text peer-checked:bg-brand-soft peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                  <Icon aria-hidden className="size-5" />
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <Field label={t("keywords")} helper={t("keywordsHint")}>
        <Textarea rows={2} value={draft.keywords} onChange={(e) => set("keywords", e.target.value)} dir={locale === "ar" ? "rtl" : undefined} />
      </Field>

      <div className="space-y-0.5">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-1 text-[15px] font-medium text-ink hover:bg-surface-2/60">
          <input type="checkbox" checked={draft.supportsDoctors} onChange={(e) => set("supportsDoctors", e.target.checked)} className={checkboxClass} />
          {t("supportsDoctors")}
        </label>
        {isEdit && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-1 text-[15px] font-medium text-ink hover:bg-surface-2/60">
            <input type="checkbox" checked={draft.active} onChange={(e) => set("active", e.target.checked)} className={checkboxClass} />
            <span>
              {t("active")}
              <span className="block text-[13px] font-normal text-ink-2">{t("activeHint")}</span>
            </span>
          </label>
        )}
      </div>

      {error !== false && <InlineAlert>{error ?? t("error")}</InlineAlert>}
      <Button type="submit" loading={pending}>
        {pending ? t("saving") : t(isEdit ? "save" : "create")}
      </Button>
    </form>
  )
}
