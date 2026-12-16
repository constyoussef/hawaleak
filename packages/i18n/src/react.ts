import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react'
import { useStore } from 'zustand'
import { createFormatters, type Formatters } from './format'
import {
  DEFAULT_LOCALE,
  directionOf,
  isRtl,
  type Direction,
  type LocaleCode,
} from './locales'
import type { Catalogue, TranslatorOptions } from './core'
import type { LanguageStore } from './store'
import type { CatalogueTree, Translate } from './types'

export interface LocaleContextValue {
  readonly locale: LocaleCode
  readonly dir: Direction
  readonly isRTL: boolean
  /** +1 in LTR, -1 in RTL: multiply X translations and rotations by it. */
  readonly dirSign: 1 | -1
  readonly format: Formatters
}

function buildValue(locale: LocaleCode): LocaleContextValue {
  return {
    locale,
    dir: directionOf(locale),
    isRTL: isRtl(locale),
    dirSign: isRtl(locale) ? -1 : 1,
    format: createFormatters(locale),
  }
}

const ARABIC = buildValue(DEFAULT_LOCALE)
const LocaleContext = createContext<LocaleContextValue>(ARABIC)

export interface I18nProviderProps {
  /** The app's language store (`createLanguageStore`). Ignored when `locale` is given. */
  readonly store?: LanguageStore
  /** Fixed locale, for tests and previews. */
  readonly locale?: LocaleCode
  readonly children?: ReactNode
}

const fallbackStore = { getState: () => ({ language: DEFAULT_LOCALE }), subscribe: () => () => {} }

/**
 * Provides the active locale. Without a provider every hook answers Arabic,
 * so un-migrated trees and old tests keep working.
 */
export function I18nProvider({ store, locale, children }: I18nProviderProps): ReactElement {
  const fromStore = useStore(
    (store ?? (fallbackStore as unknown as LanguageStore)) as LanguageStore,
    (state) => state.language,
  )
  const active = locale ?? fromStore
  const value = useMemo(() => buildValue(active), [active])
  return createElement(LocaleContext.Provider, { value }, children)
}

/** Locale, direction and number/date formatters. Re-renders when the language changes. */
export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext)
}

/** `t` for one catalogue, in the active locale, plus the locale info. */
export function useT<S extends CatalogueTree>(
  catalogue: Catalogue<S>,
  options?: TranslatorOptions,
): LocaleContextValue & { readonly t: Translate<S> } {
  const ctx = useLocale()
  const strict = options?.strict
  const onMissing = options?.onMissing
  return useMemo(
    () => ({ ...ctx, t: catalogue.translator(ctx.locale, { strict, onMissing }) }),
    [ctx, catalogue, strict, onMissing],
  )
}
