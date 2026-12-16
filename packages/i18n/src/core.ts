import { DEFAULT_LOCALE, type LocaleCode } from './locales'
import { pluralCategory } from './plural'
import type {
  Bound,
  CatalogueTree,
  CategoriesFor,
  Check,
  Expected,
  ParamValue,
  PluralEntry,
  Translate,
} from './types'

/** Declare the Arabic source catalogue. Keeps literal types so keys and placeholders are checked. */
export function defineSource<const S extends CatalogueTree>(source: S): S {
  return source
}

/**
 * Declare a translation of `Source` into locale `C`. A missing key, an extra
 * key, a missing plural form or a different `{placeholder}` is a compile error:
 *
 *   export const en = defineLocale<typeof ar, 'en'>()({ ... })
 */
export function defineLocale<Source extends CatalogueTree, C extends LocaleCode>() {
  return <const L extends Expected<Source, CategoriesFor<C>>>(
    translation: L & Check<Source, L, CategoriesFor<C>>,
  ): L => translation
}

export function isPluralEntry(value: unknown): value is PluralEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { other?: unknown }).other === 'string'
  )
}

/** Why a lookup could not use the active locale's catalogue. */
export interface MissingInfo {
  readonly kind: 'key' | 'param' | 'plural-form'
  readonly locale: LocaleCode
  readonly key: string
  readonly detail?: string
}

export interface TranslatorOptions {
  /**
   * Throw on a missing key, param or plural form instead of falling back
   * (tests). Production falls back to Arabic and calls `onMissing` (Sentry).
   */
  readonly strict?: boolean
  readonly onMissing?: (info: MissingInfo) => void
}

type Tree = { readonly [key: string]: unknown }

function lookup(tree: Tree | undefined, key: string): unknown {
  let node: unknown = tree
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined
    node = (node as Tree)[part]
  }
  return node
}

function interpolate(
  template: string,
  params: Readonly<Record<string, ParamValue>> | undefined,
  report: (param: string) => void,
): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params?.[name]
    if (value === undefined) {
      report(name)
      return whole
    }
    return String(value)
  })
}

/** Resolve one leaf to a final string for `locale`, falling back to the source. */
function resolve(
  source: Tree,
  translation: Tree | undefined,
  locale: LocaleCode,
  key: string,
  params: Readonly<Record<string, ParamValue>> | undefined,
  options: TranslatorOptions,
): string {
  const miss = (info: MissingInfo) => {
    if (options.strict) {
      throw new Error(`i18n (${info.locale}) ${info.kind} "${info.key}"${info.detail ? `: ${info.detail}` : ''}`)
    }
    options.onMissing?.(info)
  }

  let usedLocale = locale
  let entry = lookup(translation, key)
  if (entry === undefined) {
    if (locale !== DEFAULT_LOCALE) miss({ kind: 'key', locale, key })
    entry = lookup(source, key)
    usedLocale = DEFAULT_LOCALE
    if (entry === undefined) {
      miss({ kind: 'key', locale: DEFAULT_LOCALE, key })
      return key
    }
  }

  let template: string
  if (typeof entry === 'string') {
    template = entry
  } else if (isPluralEntry(entry)) {
    const count = params?.count
    if (typeof count !== 'number') {
      miss({ kind: 'param', locale: usedLocale, key, detail: '"count" must be a number' })
      template = entry.other
    } else {
      const category = pluralCategory(usedLocale, count)
      const form = entry[category]
      if (form === undefined) miss({ kind: 'plural-form', locale: usedLocale, key, detail: category })
      template = form ?? entry.other
    }
  } else {
    miss({ kind: 'key', locale: usedLocale, key, detail: 'is a namespace, not a string' })
    return key
  }

  return interpolate(template, params, (param) =>
    miss({ kind: 'param', locale: usedLocale, key, detail: param }),
  )
}

export interface Catalogue<S extends CatalogueTree> {
  readonly source: S
  /** `t` for one locale. Cheap: no work until called. */
  translator(locale: LocaleCode, options?: TranslatorOptions): Translate<S>
  /**
   * The same tree, resolved for `locale`: strings stay strings, entries with
   * placeholders or plurals become functions taking a params object. Lets
   * existing code keep reading `account.header.guestName`.
   */
  bind(locale: LocaleCode, options?: TranslatorOptions): Bound<S>
  /** The raw translation of a locale (Arabic returns the source). */
  raw(locale: LocaleCode): CatalogueTree | undefined
}

/**
 * Build a catalogue handle from the Arabic source and the other locales
 * (typed with `defineLocale`). `t('a.b', { n })` falls back to Arabic, never
 * to the key, when a translation is missing.
 */
export function createCatalogue<S extends CatalogueTree>(
  source: S,
  translations: Partial<Record<Exclude<LocaleCode, 'ar'>, CatalogueTree>> = {},
): Catalogue<S> {
  const rawOf = (locale: LocaleCode): CatalogueTree | undefined =>
    locale === DEFAULT_LOCALE ? source : translations[locale as Exclude<LocaleCode, 'ar'>]

  return {
    source,
    raw: rawOf,
    translator(locale, options = {}) {
      const translation = rawOf(locale)
      const t = (key: string, params?: Readonly<Record<string, ParamValue>>) =>
        resolve(source, translation, locale, key, params, options)
      return t as unknown as Translate<S>
    },
    bind(locale, options = {}) {
      const translation = rawOf(locale)
      const walk = (node: CatalogueTree, prefix: string): Record<string, unknown> => {
        const out: Record<string, unknown> = {}
        for (const name of Object.keys(node)) {
          const key = prefix ? `${prefix}.${name}` : name
          const value = node[name]
          if (typeof value === 'string' && !/\{\w+\}/.test(value)) {
            out[name] = resolve(source, translation, locale, key, undefined, options)
          } else if (typeof value === 'string' || isPluralEntry(value)) {
            out[name] = (params: Readonly<Record<string, ParamValue>>) =>
              resolve(source, translation, locale, key, params, options)
          } else {
            out[name] = walk(value, key)
          }
        }
        return out
      }
      return walk(source, '') as unknown as Bound<S>
    },
  }
}
