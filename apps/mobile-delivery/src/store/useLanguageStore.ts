import AsyncStorage from '@react-native-async-storage/async-storage'
import { createLanguageStore } from '@hawaleak/i18n'

/**
 * The rider's language (`hawaleak-language`), Arabic until they choose
 * English. Persisted to AsyncStorage (ADR-061).
 */
export const useLanguageStore = createLanguageStore(AsyncStorage)
