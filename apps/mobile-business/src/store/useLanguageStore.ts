import * as SecureStore from 'expo-secure-store'
import { createLanguageStore } from '@hawaleak/i18n'

const secureStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      return await SecureStore.getItemAsync(name)
    } catch {
      return null
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      await SecureStore.setItemAsync(name, value)
    } catch {
      // Unreadable/readonly storage: ignore.
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      await SecureStore.deleteItemAsync(name)
    } catch {
      // Ignore.
    }
  },
}

/**
 * The owner's language (`hawaleak-language`), Arabic until they choose
 * English. Persisted via SecureStore (ADR-061).
 */
export const useLanguageStore = createLanguageStore(secureStorage)
