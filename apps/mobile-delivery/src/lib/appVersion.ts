/**
 * JS build number. Bump by one on every OTA publish
 * (`pnpm --filter @hawaleak/mobile-delivery ota:production`; the script
 * refuses a build not higher than the one in ota-builds.json). Never lower it.
 */
export const JS_BUILD = 1

const LRI = '⁦'
const PDI = '⁩'

/** "الإصدار 0.1.0 · بناء 1", numbers isolated left-to-right inside RTL text. */
export function versionLabel(nativeVersion: string | undefined, jsBuild: number = JS_BUILD): string {
  return `الإصدار ${LRI}${nativeVersion || '0.0.0'}${PDI} · بناء ${LRI}${jsBuild}${PDI}`
}
