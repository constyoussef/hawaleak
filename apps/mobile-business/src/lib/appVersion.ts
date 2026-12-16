import Constants from 'expo-constants'
import type { LocaleCode } from '@hawaleak/i18n'
import { getBusinessCore } from '@/i18n/businessCore'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * JS build number. Bump by one on every OTA publish
 * (`pnpm --filter @hawaleak/mobile-business ota:production`; the script
 * refuses a build not higher than the one in ota-builds.json). Never lower it.
 */
export const JS_BUILD = 5

const LRI = '\u2066'
const PDI = '\u2069'

/** Wrap text so it keeps its left-to-right order inside an Arabic sentence. */
export const ltr = (text: string): string => `${LRI}${text}${PDI}`

/** "الإصدار 0.1.0 · بناء 1" / "Version 0.1.0 · Build 1", isolated in RTL. */
export function versionLabel(
  nativeVersion: string | undefined,
  jsBuild: number = JS_BUILD,
  locale: LocaleCode = useLanguageStore.getState().language,
): string {
  const ver = nativeVersion || '0.0.0'
  const bld = String(jsBuild)
  const isolate = (v: string) => (locale === 'ar' ? ltr(v) : v)
  return getBusinessCore(locale).versionLabel({
    version: isolate(ver),
    build: isolate(bld),
  })
}

export function currentVersionLabel(
  locale: LocaleCode = useLanguageStore.getState().language,
): string {
  return versionLabel(Constants.expoConfig?.version, JS_BUILD, locale)
}
