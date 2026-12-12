import Constants from 'expo-constants'

/**
 * JS build number. Bump by one on every OTA publish (once OTA exists for
 * this app). Never lower it.
 */
export const JS_BUILD = 2

const LRI = '⁦'
const PDI = '⁩'

/** Wrap text so it keeps its left-to-right order inside an Arabic sentence. */
export const ltr = (text: string): string => `${LRI}${text}${PDI}`

/** "الإصدار 0.1.0 · بناء 1", each number isolated from the Arabic. */
export function versionLabel(nativeVersion: string | undefined, jsBuild: number = JS_BUILD): string {
  return `الإصدار ${ltr(nativeVersion || '0.0.0')} · بناء ${ltr(String(jsBuild))}`
}

export function currentVersionLabel(): string {
  return versionLabel(Constants.expoConfig?.version)
}
