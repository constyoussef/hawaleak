import { requireOptionalNativeModule } from 'expo'

/**
 * Haptic feedback, safe on binaries that do not ship `expo-haptics`.
 *
 * `runtimeVersion` follows the app version, so an OTA update can land on a
 * binary built before the native module was added. The module is therefore
 * detected first (`requireOptionalNativeModule` returns null instead of
 * throwing) and `expo-haptics` is only required lazily when it exists. When
 * it does not, or haptics are switched off, every call is a silent no-op.
 * Calls are fire-and-forget: errors are swallowed and nothing is awaited.
 */
type HapticsModule = typeof import('expo-haptics')

let enabled = true
let cached: HapticsModule | null | undefined

/** Single switch for a future "haptics" setting. Default on. */
export function setHapticsEnabled(next: boolean): void {
  enabled = next
}

function load(): HapticsModule | null {
  if (cached !== undefined) return cached
  try {
    if (requireOptionalNativeModule('ExpoHaptics') == null) {
      cached = null
    } else {
      cached = require('expo-haptics') as HapticsModule
    }
  } catch {
    cached = null
  }
  return cached
}

function run(fn: (h: HapticsModule) => Promise<void>): void {
  if (!enabled) return
  try {
    const h = load()
    if (h) fn(h).catch(() => undefined)
  } catch {
    // Never let feedback break an interaction.
  }
}

export const haptics = {
  /** A tick for moving between options (chips, segments, tabs). */
  selection: () => run((h) => h.selectionAsync()),
  /** A light tap for toggles and saves. */
  light: () => run((h) => h.impactAsync(h.ImpactFeedbackStyle.Light)),
  success: () =>
    run((h) => h.notificationAsync(h.NotificationFeedbackType.Success)),
  warning: () =>
    run((h) => h.notificationAsync(h.NotificationFeedbackType.Warning)),
  error: () =>
    run((h) => h.notificationAsync(h.NotificationFeedbackType.Error)),
}
