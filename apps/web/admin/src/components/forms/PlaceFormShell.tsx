"use client"

import { FormProvider, type FieldValues, type UseFormReturn } from "react-hook-form"
import { useTranslations } from "next-intl"
import type { PlaceType } from "@hawaleak/types"
import { FormSection } from "../ui/FormSection"
import { PLACE_TYPE_ICONS } from "../places/PlaceTypeBadge"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"

interface PlaceFormShellProps<T extends FieldValues> {
  form: UseFormReturn<T>
  type: PlaceType
  onSubmit: (data: T) => Promise<void>
  isLoading?: boolean
  /** The type-specific section. */
  children: React.ReactNode
}

/** Shared frame for every place form: common fields, the type section, save bar. */
export function PlaceFormShell<T extends FieldValues>({
  form,
  type,
  onSubmit,
  isLoading = false,
  children,
}: PlaceFormShellProps<T>) {
  const t = useTranslations("forms")
  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <SharedPlaceFields type={type} />

        <FormSection title={t(`sections.${type}`)} icon={PLACE_TYPE_ICONS[type]}>
          {children}
        </FormSection>

        <div className="sticky bottom-4 bg-background/95 backdrop-blur p-4 rounded-xl border border-border flex items-center justify-end gap-3 shadow-lg">
          {Object.keys(form.formState.errors).length > 0 && (
            <p role="alert" className="text-sm text-destructive me-auto">
              {t("errors.fixBelow")}
            </p>
          )}
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {isLoading ? t("saving") : t("save")}
          </button>
        </div>
      </form>
    </FormProvider>
  )
}
