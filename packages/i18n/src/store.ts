import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { DEFAULT_LOCALE, isLocaleCode, type LocaleCode } from './locales'

export const LANGUAGE_STORAGE_KEY = 'hawaleak-language'

export interface LanguageState {
  language: LocaleCode
  setLanguage: (language: LocaleCode) => void
}

export type LanguageStore = UseBoundStore<StoreApi<LanguageState>> & {
  persist: {
    hasHydrated: () => boolean
    onFinishHydration: (fn: (state: LanguageState) => void) => () => void
    rehydrate: () => Promise<void> | void
  }
}

/**
 * The user's language choice, persisted like the theme store
 * (`hawaleak-theme`): zustand `persist` over an async key-value storage.
 * Pass AsyncStorage (consumer, delivery) or a SecureStore adapter (business).
 * Arabic until the user chooses otherwise; a stored value that is not a known
 * locale is ignored. The splash waits for `persist.hasHydrated()`.
 */
export function createLanguageStore(storage: StateStorage): LanguageStore {
  return create<LanguageState>()(
    persist(
      (set) => ({
        language: DEFAULT_LOCALE,
        setLanguage: (language) => {
          if (isLocaleCode(language)) set({ language })
        },
      }),
      {
        name: LANGUAGE_STORAGE_KEY,
        storage: createJSONStorage(() => storage),
        partialize: (state) => ({ language: state.language }) as LanguageState,
        merge: (persisted, current) => {
          const stored = (persisted as { language?: unknown } | undefined)?.language
          return { ...current, language: isLocaleCode(stored) ? stored : current.language }
        },
      },
    ),
  ) as LanguageStore
}
