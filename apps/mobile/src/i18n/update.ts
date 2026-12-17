import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for startup & forced-update screens
 * (`StartupUpdateScreen.tsx`, `UpdateRequiredScreen.tsx`, ADR-061 P3a-1).
 */
export const ar = defineSource({
  brandName: 'حواليك',
  startup: {
    applying: 'جاري تطبيق التحديث…',
    downloading: 'جاري تحميل التحديث… {percent}%',
  },
  required: {
    title: 'فيه تحديث جديد لازم',
    body: 'النسخة دي من حواليك مبقتش شغالة. حدّث التطبيق عشان تكمل.',
    failed: 'التحديث موصلش. اتأكد من النت وجرّب تاني.',
    reloadButton: 'حدّث دلوقتي',
    openTestFlight: 'افتح TestFlight',
    openStore: 'افتح المتجر',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  brandName: 'Hawaleak',
  startup: {
    applying: 'Applying update…',
    downloading: 'Downloading update… {percent}%',
  },
  required: {
    title: 'Update required',
    body: 'This version of Hawaleak is no longer supported. Update the app to continue.',
    failed: 'Update failed. Check your connection and try again.',
    reloadButton: 'Update now',
    openTestFlight: 'Open TestFlight',
    openStore: 'Open store',
  },
})

export const updateCatalogue = createCatalogue(ar, { en })

export const updateStrings = updateCatalogue.bind('ar')

export function useUpdateStrings() {
  const { locale } = useLocale()
  return updateCatalogue.bind(locale)
}
