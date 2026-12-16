import AsyncStorage from '@react-native-async-storage/async-storage'
import { createLanguageStore } from '@hawaleak/i18n'

/**
 * The user's language (`hawaleak-language`), Arabic until they choose
 * English. Persisted like the theme store. No screen sets it yet (ADR-061 P2:
 * English needs the native direction change first), so every user is Arabic.
 */
export const useLanguageStore = createLanguageStore(AsyncStorage)
