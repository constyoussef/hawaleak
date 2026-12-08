'use client'

import { Controller, useFormContext } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import { OPTIONS, type OptionGroup } from '@/lib/validations/options'

/**
 * Form fields bound to the surrounding <FormProvider>. Each field's label
 * comes from `forms.fields.<name>`, its placeholder (when asked for) from
 * `forms.placeholders.<name>`, and its error from `forms.errors.<message>`.
 */

export const inputClass =
  'w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60'

const KNOWN_ERRORS = ['required', 'invalidUrl', 'invalidLat', 'invalidLng']

function FieldError({ name }: { name: string }) {
  const t = useTranslations('forms.errors')
  const { formState } = useFormContext()
  const message = formState.errors[name]?.message
  if (!formState.errors[name]) return null
  const key =
    typeof message === 'string' && KNOWN_ERRORS.includes(message)
      ? message
      : 'invalid'
  return <p className="text-xs text-destructive mt-1">{t(key)}</p>
}

function Label({ name, required }: { name: string; required?: boolean }) {
  const t = useTranslations('forms.fields')
  return (
    <label
      htmlFor={name}
      className="block text-sm font-medium text-foreground mb-1"
    >
      {t(name)}
      {required && <span className="text-destructive ms-1">*</span>}
    </label>
  )
}

interface TextFieldProps {
  name: string
  type?: 'text' | 'url' | 'tel' | 'number'
  placeholder?: boolean
  required?: boolean
  /** Force direction for content that is always LTR (URLs, phones) or RTL (Arabic names). */
  dir?: 'ltr' | 'rtl'
  hint?: boolean
}

export function TextField({
  name,
  type = 'text',
  placeholder,
  required,
  dir,
  hint,
}: TextFieldProps) {
  const t = useTranslations('forms')
  const { register } = useFormContext()
  const isNumber = type === 'number'
  return (
    <div>
      <Label name={name} required={required} />
      <input
        id={name}
        {...register(name, isNumber ? { valueAsNumber: true } : undefined)}
        type={type}
        step={isNumber ? 'any' : undefined}
        dir={
          dir ??
          (type === 'url' || type === 'tel' || isNumber ? 'ltr' : undefined)
        }
        placeholder={placeholder ? t(`placeholders.${name}`) : undefined}
        className={inputClass}
      />
      {hint && (
        <span className="text-xs text-muted-foreground mt-1 block">
          {t(`hints.${name}`)}
        </span>
      )}
      <FieldError name={name} />
    </div>
  )
}

export function TextareaField({
  name,
  rows = 2,
  placeholder,
  hint,
}: {
  name: string
  rows?: number
  placeholder?: boolean
  hint?: boolean
}) {
  const t = useTranslations('forms')
  const { register } = useFormContext()
  return (
    <div>
      <Label name={name} />
      <textarea
        id={name}
        {...register(name)}
        rows={rows}
        placeholder={placeholder ? t(`placeholders.${name}`) : undefined}
        className={inputClass}
      />
      {hint && (
        <span className="text-xs text-muted-foreground mt-1 block">
          {t(`hints.${name}`)}
        </span>
      )}
      <FieldError name={name} />
    </div>
  )
}

export type SelectOption = { value: string; label: string }

/** Translated options for an OPTIONS group, in declaration order. */
export function useChoiceOptions(group: OptionGroup): SelectOption[] {
  const t = useTranslations(`forms.options.${group}`)
  return Object.entries(OPTIONS[group]).map(([key, value]) => ({
    value,
    label: t(key),
  }))
}

interface SelectFieldProps {
  name: string
  options: SelectOption[]
  /** Label for an empty first option; omit for required selects. */
  emptyLabel?: string
}

export function SelectField({ name, options, emptyLabel }: SelectFieldProps) {
  const { register } = useFormContext()
  return (
    <div>
      <Label name={name} />
      <select id={name} {...register(name)} className={inputClass}>
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldError name={name} />
    </div>
  )
}

/** Optional single choice from an OPTIONS group, with a "Choose…" empty option. */
export function ChoiceField({
  name,
  group,
}: {
  name: string
  group: OptionGroup
}) {
  const t = useTranslations('forms')
  return (
    <SelectField
      name={name}
      options={useChoiceOptions(group)}
      emptyLabel={t('choose')}
    />
  )
}

export function CheckboxField({ name }: { name: string }) {
  const t = useTranslations('forms.fields')
  const { register } = useFormContext()
  return (
    <div className="flex items-center gap-2">
      <input
        id={name}
        {...register(name)}
        type="checkbox"
        className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
      />
      <label
        htmlFor={name}
        className="text-sm font-medium text-foreground cursor-pointer"
      >
        {t(name)}
      </label>
    </div>
  )
}

/** Multi-select stored as an array of OPTIONS values. */
export function CheckboxGroupField({
  name,
  group,
}: {
  name: string
  group: OptionGroup
}) {
  const options = useChoiceOptions(group)
  const { control } = useFormContext()
  const t = useTranslations('forms.fields')
  return (
    <fieldset>
      <legend className="block text-sm font-medium text-foreground mb-2">
        {t(name)}
      </legend>
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          const selected: string[] = field.value ?? []
          return (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {options.map((o) => (
                <label
                  key={o.value}
                  className="flex items-center gap-2 p-2 rounded-lg border border-border bg-background text-sm cursor-pointer hover:bg-accent"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(o.value)}
                    onChange={(e) =>
                      field.onChange(
                        e.target.checked
                          ? [...selected, o.value]
                          : selected.filter((v) => v !== o.value),
                      )
                    }
                    className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
                  />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          )
        }}
      />
      <FieldError name={name} />
    </fieldset>
  )
}
