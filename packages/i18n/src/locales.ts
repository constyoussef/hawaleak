/**
 * Locale metadata (ADR-061). Adding a language is one entry here, one plural
 * rule in plural.ts and one catalogue file per feature.
 */
export type LocaleCode = 'ar' | 'en'

export type Direction = 'rtl' | 'ltr'

export interface LocaleInfo {
  readonly code: LocaleCode
  readonly dir: Direction
  /**
   * BCP 47 tag for Intl: Western digits (`nu-latn`, ADR-048 #6) and the
   * Gregorian calendar (`ca-gregory`; some engines default `ar-*` to Hijri).
   */
  readonly intl: string
  /** The language written in itself. Never translated (language picker). */
  readonly nativeName: string
}

export const LOCALES: { readonly [C in LocaleCode]: LocaleInfo } = {
  ar: { code: 'ar', dir: 'rtl', intl: 'ar-EG-u-ca-gregory-nu-latn', nativeName: 'العربية' },
  en: { code: 'en', dir: 'ltr', intl: 'en-GB-u-ca-gregory-nu-latn', nativeName: 'English' },
}

export const LOCALE_CODES: readonly LocaleCode[] = ['ar', 'en']

/** Arabic is the default in every app regardless of the phone language. */
export const DEFAULT_LOCALE: LocaleCode = 'ar'

export function isLocaleCode(value: unknown): value is LocaleCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALES, value)
}

export function directionOf(locale: LocaleCode): Direction {
  return LOCALES[locale].dir
}

export function isRtl(locale: LocaleCode): boolean {
  return LOCALES[locale].dir === 'rtl'
}

/** The slice of React Native's `I18nManager` we use (kept structural so the package has no RN import). */
export interface I18nManagerLike {
  readonly isRTL: boolean
  allowRTL(allow: boolean): void
  forceRTL(force: boolean): void
}

/**
 * Store the direction of `locale` natively. A running app does not re-layout
 * until reloaded, so the caller reloads when `needsReload` is true.
 */
export function syncDirection(
  manager: I18nManagerLike,
  locale: LocaleCode,
): { needsReload: boolean } {
  const rtl = isRtl(locale)
  manager.allowRTL(rtl)
  manager.forceRTL(rtl)
  return { needsReload: manager.isRTL !== rtl }
}
