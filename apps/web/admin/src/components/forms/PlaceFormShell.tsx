"use client"

import { FormProvider, type FieldValues, type UseFormReturn } from "react-hook-form"
import { useTranslations } from "next-intl"
import type { PlaceType } from "@hawaleak/types"
import { Button } from "@hawaleak/ui"
import { FormSection } from "../ui/FormSection"
import { PlaceTypeIcon } from "../places/PlaceTypeBadge"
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
  const hasErrors = Object.keys(form.formState.errors).length > 0
  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <SharedPlaceFields type={type} />

        <FormSection title={t(`sections.${type}`)} icon={<PlaceTypeIcon type={type} className="size-7 rounded-xs [&_svg]:size-4" />}>
          {children}
        </FormSection>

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
    </FormProvider>
  )
}
