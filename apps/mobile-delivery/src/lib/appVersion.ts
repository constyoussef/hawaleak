import type { LocaleCode } from '@hawaleak/i18n'
import { getDeliveryStrings } from '@/i18n/delivery'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * JS build number. Bump by one on every OTA publish
 * (`pnpm --filter @hawaleak/mobile-delivery ota:production`; the script
 * refuses a build not higher than the one in ota-builds.json). Never lower it.
 */
export const JS_BUILD = 2

const LRI = '\u2066'
const PDI = '\u2069'

/** "الإصدار 0.1.0 · بناء 1" / "Version 0.1.0 · Build 1", numbers isolated in RTL. */
export function versionLabel(
  nativeVersion: string | undefined,
  jsBuild: number = JS_BUILD,
  locale: LocaleCode = useLanguageStore.getState().language,
): string {
  const ver = nativeVersion || '0.0.0'
  const bld = String(jsBuild)
  const isolate = (v: string) => (locale === 'ar' ? `${LRI}${v}${PDI}` : v)
  return getDeliveryStrings(locale).versionLabel({
    version: isolate(ver),
    build: isolate(bld),
  })
}
