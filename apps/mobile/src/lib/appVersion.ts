/**
 * Minimum-version gate (M1.1, ADR-034). The app sends
 * `X-App-Version: <native version>+<JS_BUILD>`; the API answers 426
 * `{ code: 'UPDATE_REQUIRED' }` below its MIN_APP_JS_BUILD and the app
 * shows the update screen.
 */

/**
 * JS build number. **Bump by one on every OTA publish** (release-policy.md);
 * scripts/ota-publish.mjs prints it so the bump is checked before publishing.
 * Never lower it: the API compares it against MIN_APP_JS_BUILD.
 */
export const JS_BUILD = 12

export const APP_VERSION_HEADER = 'X-App-Version'

export function appVersionHeader(nativeVersion: string | undefined, jsBuild: number = JS_BUILD): string {
  return `${nativeVersion || '0.0.0'}+${jsBuild}`
}

/** True for the API's 426 UPDATE_REQUIRED answer (axios error shape). */
export function isUpdateRequired(error: unknown): boolean {
  const response = (error as { response?: { status?: number; data?: { code?: unknown } } } | null)?.response
  return response?.status === 426 && response.data?.code === 'UPDATE_REQUIRED'
}

export interface UpdateUrls {
  ios?: string
  android?: string
}

/** Where the store button goes on this platform, or null to hide it. */
export function storeUrlFor(platform: string, urls: UpdateUrls | undefined): string | null {
  const url = platform === 'ios' ? urls?.ios : platform === 'android' ? urls?.android : undefined
  return typeof url === 'string' && url.length > 0 ? url : null
}
