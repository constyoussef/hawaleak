import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * Core shell, tabs, version, and language-switcher strings for Business app
 * (ADR-061 P3b-1).
 */
export const ar = defineSource({
  updateTitle: 'في تحديث جديد',
  loading: 'جاري التحميل…',
  updateBody: 'لازم تحدّث التطبيق عشان تكمّل استخدامه.',
  tabs: {
    shop: 'النهارده',
    branches: 'الفروع',
    catalog: 'الكتالوج',
    team: 'الفريق',
    account: 'الحساب',
  },
  branchTitle: 'الفرع',
  versionLabel: 'الإصدار {version} · بناء {build}',
  languageSection: {
    title: 'اللغة / Language',
    ar: 'العربية',
    en: 'English',
    restartHint: 'اقفل التطبيق وافتحه تاني عشان الاتجاه يتحدّث بالكامل.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  updateTitle: 'Update available',
  loading: 'Loading…',
  updateBody: 'Please update the app to continue.',
  tabs: {
    shop: 'Today',
    branches: 'Branches',
    catalog: 'Catalog',
    team: 'Team',
    account: 'Account',
  },
  branchTitle: 'Branch',
  versionLabel: 'Version {version} · Build {build}',
  languageSection: {
    title: 'اللغة / Language',
    ar: 'العربية',
    en: 'English',
    restartHint: 'Close and reopen the app to apply layout direction.',
  },
})

export const businessCoreCatalogue = createCatalogue(ar, { en })

export function getBusinessCore(
  locale: LocaleCode = useLanguageStore.getState().language,
) {
  return businessCoreCatalogue.bind(locale)
}

export function useBusinessCore() {
  const { locale } = useLocale()
  return businessCoreCatalogue.bind(locale)
}
