import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for shared UI primitives (`ConfirmDialog`, `EmptyState`,
 * `SaveButton`, `SearchField`, `Sheet`, `Skeleton`, `Wordmark`),
 * `ProfileHeader` separator, and `useSaveFeedback` (ADR-061 P3a-2).
 */
export const ar = defineSource({
  wordmark: 'حواليك',
  cancel: 'إلغاء',
  close: 'إغلاق',
  clear: 'مسح',
  save: 'حفظ',
  savedToast: 'اتحفظ',
  loading: 'جاري التحميل',
  errorTitle: 'تعذر تحميل البيانات',
  errorRetry: 'إعادة المحاولة',
  commaSeparator: '، ',
})

export const en = defineLocale<typeof ar, 'en'>()({
  wordmark: 'Hawaleak',
  cancel: 'Cancel',
  close: 'Close',
  clear: 'Clear',
  save: 'Save',
  savedToast: 'Saved',
  loading: 'Loading',
  errorTitle: 'Could not load data',
  errorRetry: 'Retry',
  commaSeparator: ', ',
})

export const uiCatalogue = createCatalogue(ar, { en })

export const uiStrings = uiCatalogue.bind('ar')

export function useUiStrings() {
  const { locale } = useLocale()
  return uiCatalogue.bind(locale)
}
