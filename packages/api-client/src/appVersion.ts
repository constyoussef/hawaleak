/**
 * Minimum-version gate helpers (M1.1, ADR-034). Seeded from
 * apps/mobile/src/lib/appVersion.ts (the mobile app keeps its own copy until
 * after the beta, per the P4.0 plan). The client sends
 * `X-App-Version: <native version>+<JS_BUILD>`; the API answers 426
 * `{ code: 'UPDATE_REQUIRED' }` below its MIN_APP_JS_BUILD.
 *
 * Each app owns its JS_BUILD constant and passes it in; there is no default
 * here so two apps can never share one counter by accident.
 */

export const APP_VERSION_HEADER = 'X-App-Version'

export function appVersionHeader(
  nativeVersion: string | undefined,
  jsBuild: number,
): string {
  return `${nativeVersion || '0.0.0'}+${jsBuild}`
}

/** True for the API's 426 UPDATE_REQUIRED answer (axios error shape). */
export function isUpdateRequired(error: unknown): boolean {
  const response = (
    error as {
      response?: { status?: number; data?: { code?: unknown } }
    } | null
  )?.response
  return response?.status === 426 && response.data?.code === 'UPDATE_REQUIRED'
}
