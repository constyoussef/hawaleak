import { DevSettings, I18nManager } from 'react-native'
import * as Updates from 'expo-updates'
import { isRtl, syncDirection, type I18nManagerLike, type LocaleCode } from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * Keep native layout direction aligned with the hydrated language preference
 * without forcing RTL over an existing English choice (ADR-061 P2).
 * Only writes to `I18nManager` when the native flag disagrees with `language`
 * (e.g. Expo Go or a stale native build).
 */
export function reconcileStartupDirection(
  language: LocaleCode,
  manager: I18nManagerLike = I18nManager,
): { needsReload: boolean } {
  if (manager.isRTL === isRtl(language)) {
    return { needsReload: false }
  }
  return syncDirection(manager, language)
}

export interface ApplyLanguageDeps {
  readonly manager?: I18nManagerLike
  readonly setLanguage?: (language: LocaleCode) => void
  readonly reload?: () => Promise<void> | void
}

/**
 * Persist a new language choice, store its RTL/LTR flag natively, and reload
 * the JS runtime when layout direction changed. Returns `reloaded: false` if
 * reload throws so callers can ask the user to restart the app.
 */
export async function applyLanguage(
  language: LocaleCode,
  deps?: ApplyLanguageDeps,
): Promise<{ needsReload: boolean; reloaded: boolean }> {
  const setLanguage = deps?.setLanguage ?? useLanguageStore.getState().setLanguage
  setLanguage(language)

  const manager = deps?.manager ?? I18nManager
  const { needsReload } = syncDirection(manager, language)
  if (!needsReload) {
    return { needsReload: false, reloaded: false }
  }

  try {
    if (deps?.reload) {
      await deps.reload()
    } else if (__DEV__) {
      DevSettings.reload()
    } else {
      await Updates.reloadAsync()
    }
    return { needsReload: true, reloaded: true }
  } catch {
    return { needsReload: true, reloaded: false }
  }
}
