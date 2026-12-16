import type { LocaleCode } from './locales'
import type { PluralCategory } from './plural'

/**
 * A catalogue is a nested object of templates. A template is a string with
 * `{name}` placeholders. A plural entry is an object with an `other` form (and
 * the other CLDR forms the locale needs); inside it `{count}` is the number.
 * `other` is therefore a reserved key: do not use it as a namespace name.
 */
export interface PluralEntry {
  readonly zero?: string
  readonly one?: string
  readonly two?: string
  readonly few?: string
  readonly many?: string
  readonly other: string
}

export interface CatalogueTree {
  readonly [key: string]: string | PluralEntry | CatalogueTree
}

export type ParamValue = string | number

/** The `{names}` inside one template string. */
export type PlaceholdersOf<S extends string> =
  S extends `${string}{${infer P}}${infer Rest}` ? P | PlaceholdersOf<Rest> : never

type IsPlural<V> = V extends string ? false : V extends { readonly other: string } ? true : false

/** All placeholders of a leaf; for a plural, the union over its forms. */
type LeafPlaceholders<V> = V extends string
  ? PlaceholdersOf<V>
  : V extends { readonly other: string }
    ? PlaceholdersOf<Extract<V[keyof V], string>>
    : never

/** Dotted keys of the leaves (strings and plural entries) of a catalogue. */
export type KeyOf<S> = {
  [K in keyof S & string]: S[K] extends string
    ? K
    : IsPlural<S[K]> extends true
      ? K
      : `${K}.${KeyOf<S[K]>}`
}[keyof S & string]

export type ValueAt<S, K extends string> = K extends `${infer Head}.${infer Tail}`
  ? Head extends keyof S
    ? ValueAt<S[Head], Tail>
    : never
  : K extends keyof S
    ? S[K]
    : never

/** The params object a leaf needs. Plural leaves also need `count: number`. */
export type ParamsOf<V> =
  IsPlural<V> extends true
    ? { count: number } & { [P in Exclude<LeafPlaceholders<V>, 'count'>]: ParamValue }
    : { [P in LeafPlaceholders<V>]: ParamValue }

/** Rest-arguments: nothing for a plain string, one params object otherwise. */
export type ParamsArgs<V> = [keyof ParamsOf<V>] extends [never] ? [] : [params: ParamsOf<V>]

// ── Validating a translation against the source ──────────────────────────

type NormPlaceholders<V> = IsPlural<V> extends true ? Exclude<LeafPlaceholders<V>, 'count'> : LeafPlaceholders<V>

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

declare const mismatch: unique symbol
/** Shown in the compile error when a translation's placeholders differ from the source's. */
export interface PlaceholderMismatch<K> {
  readonly [mismatch]: K
  readonly error: 'placeholders differ from the Arabic source'
}

/** The shape a translation must have: same keys, string leaves, the locale's plural forms. */
export type Expected<S, C extends PluralCategory> = S extends string
  ? string
  : IsPlural<S> extends true
    ? { readonly [F in C]: string }
    : { readonly [K in keyof S]: Expected<S[K], C> }

/** Per-key checks: no extra keys, no extra plural forms, same placeholders. */
export type Check<S, L, C extends PluralCategory> = {
  readonly [K in keyof L]: K extends keyof S
    ? S[K] extends string
      ? Same<NormPlaceholders<S[K]>, NormPlaceholders<L[K]>> extends true
        ? L[K]
        : PlaceholderMismatch<K>
      : IsPlural<S[K]> extends true
        ? Same<NormPlaceholders<S[K]>, NormPlaceholders<L[K]>> extends true
          ? { readonly [F in keyof L[K]]: F extends C ? L[K][F] : never }
          : PlaceholderMismatch<K>
        : Check<S[K], L[K], C>
    : never
}

/** The plural forms a locale must provide (mirrors PLURAL_CATEGORIES in plural.ts). */
export type CategoriesFor<C extends LocaleCode> = C extends 'ar'
  ? 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'
  : 'one' | 'other'

/** What `bind()` returns: the same tree, strings with no placeholders stay strings, others become functions. */
export type Bound<S> = {
  readonly [K in keyof S]: S[K] extends string
    ? [PlaceholdersOf<S[K]>] extends [never]
      ? string
      : (params: ParamsOf<S[K]>) => string
    : IsPlural<S[K]> extends true
      ? (params: ParamsOf<S[K]>) => string
      : Bound<S[K]>
}

export type Translate<S> = <K extends KeyOf<S>>(
  key: K,
  ...args: ParamsArgs<ValueAt<S, K>>
) => string
