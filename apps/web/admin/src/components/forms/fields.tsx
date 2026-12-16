'use client'

import { Controller, useFormContext } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import { Label } from '@hawaleak/ui'
import { cn } from '@hawaleak/utils'
import { OPTIONS, type OptionGroup } from '@/lib/validations/options'
import { checkboxClass, inputClass, selectClass, textareaClass } from './fieldStyles'

/**
 * Form fields bound to the surrounding <FormProvider>. Each field's label
 * comes from `forms.fields.<name>`, its placeholder (when asked for) from
 * `forms.placeholders.<name>`, and its error from `forms.errors.<message>`.
 */

const KNOWN_ERRORS = ['required', 'invalidUrl', 'invalidLat', 'invalidLng']

const noteId = (name: string) => `${name}-note`

function useFieldError(name: string) {
  const { formState } = useFormContext()
  const err = formState.errors[name]
  if (!err) return null
  const message = err.message
  return typeof message === 'string' && KNOWN_ERRORS.includes(message) ? message : 'invalid'
}

/** Error (preferred) or hint under a field, linked via aria-describedby. */
function Note({ name, hint }: { name: string; hint?: boolean }) {
  const t = useTranslations('forms')
  const error = useFieldError(name)
  if (error) {
    return (
      <p id={noteId(name)} role="alert" className="text-[13px] leading-5 text-danger">
        {t(`errors.${error}` as Parameters<typeof t>[0])}
      </p>
    )
  }
  if (!hint) return null
  return (
    <p id={noteId(name)} className="text-[13px] leading-5 text-ink-2">
      {t(`hints.${name}` as Parameters<typeof t>[0])}
    </p>
  )
}

function FieldLabel({ name, required }: { name: string; required?: boolean }) {
  const t = useTranslations('forms.fields')
  return (
    <Label htmlFor={name}>
      {t(name as Parameters<typeof t>[0])}
      {required && (
        <span aria-hidden className="ms-1 text-danger">
          *
        </span>
      )}
    </Label>
  )
}

function useAria(name: string, hint?: boolean, required?: boolean) {
  const error = useFieldError(name)
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? noteId(name) : undefined,
    'aria-required': required || undefined,
  }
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

export function TextField({ name, type = 'text', placeholder, required, dir, hint }: TextFieldProps) {
  const t = useTranslations('forms')
  const { register } = useFormContext()
  const isNumber = type === 'number'
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel name={name} required={required} />
      <input
        id={name}
        {...register(name, isNumber ? { valueAsNumber: true } : undefined)}
        {...useAria(name, hint, required)}
        type={type}
        step={isNumber ? 'any' : undefined}
        dir={dir ?? (type === 'url' || type === 'tel' || isNumber ? 'ltr' : undefined)}
        placeholder={placeholder ? t(`placeholders.${name}` as Parameters<typeof t>[0]) : undefined}
        className={cn(inputClass, (dir === 'ltr' || type !== 'text') && 'text-start')}
      />
      <Note name={name} hint={hint} />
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
    <div className="flex flex-col gap-1.5">
      <FieldLabel name={name} />
      <textarea
        id={name}
        {...register(name)}
        {...useAria(name, hint)}
        rows={rows}
        placeholder={placeholder ? t(`placeholders.${name}` as Parameters<typeof t>[0]) : undefined}
        className={textareaClass}
      />
      <Note name={name} hint={hint} />
    </div>
  )
}

export type SelectOption = { value: string; label: string }

/** Translated options for an OPTIONS group, in declaration order. */
export function useChoiceOptions(group: OptionGroup): SelectOption[] {
  const t = useTranslations(`forms.options.${group}` as Parameters<typeof useTranslations>[0])
  return Object.entries(OPTIONS[group]).map(([key, value]) => ({
    value,
    label: t(key as Parameters<typeof t>[0]),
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
    <div className="flex flex-col gap-1.5">
      <FieldLabel name={name} />
      <select id={name} {...register(name)} {...useAria(name)} className={selectClass}>
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Note name={name} />
    </div>
  )
}

/** Optional single choice from an OPTIONS group, with a "Choose…" empty option. */
export function ChoiceField({ name, group }: { name: string; group: OptionGroup }) {
  const t = useTranslations('forms')
  return <SelectField name={name} options={useChoiceOptions(group)} emptyLabel={t('choose')} />
}

export function CheckboxField({ name }: { name: string }) {
  const t = useTranslations('forms.fields')
  const { register } = useFormContext()
  return (
    <label
      htmlFor={name}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-1 text-[15px] font-medium text-ink hover:bg-surface-2/60"
    >
      <input id={name} {...register(name)} type="checkbox" className={checkboxClass} />
      {t(name as Parameters<typeof t>[0])}
    </label>
  )
}

/** Multi-select stored as an array of OPTIONS values. */
export function CheckboxGroupField({ name, group }: { name: string; group: OptionGroup }) {
  const options = useChoiceOptions(group)
  const { control } = useFormContext()
  const t = useTranslations('forms.fields')
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={useFieldError(name) ? noteId(name) : undefined}>
      <legend className="mb-2 text-sm font-semibold text-ink">{t(name as Parameters<typeof t>[0])}</legend>
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          const selected: string[] = field.value ?? []
          return (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {options.map((o) => {
                const checked = selected.includes(o.value)
                return (
                  <label
                    key={o.value}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm border px-3 py-2 text-sm transition-colors',
                      checked
                        ? 'border-brand-text/40 bg-brand-soft text-ink'
                        : 'border-separator bg-surface text-ink hover:bg-surface-2',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        field.onChange(
                          e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value),
                        )
                      }
                      className={checkboxClass}
                    />
                    <span>{o.label}</span>
                  </label>
                )
              })}
            </div>
          )
        }}
      />
      <Note name={name} />
    </fieldset>
  )
}
