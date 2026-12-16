import type { LocaleCode } from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * The saved language, for helpers that run outside React (`lib/`). Changing
 * the language reloads the JS (`applyLanguage`), so this stays right for the
 * whole run. Components that already have `useLocale()` may pass it instead.
 */
export const currentLocale = (): LocaleCode => useLanguageStore.getState().language
