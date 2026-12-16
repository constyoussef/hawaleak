import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for shared navigation headers (`AppHeader.tsx`,
 * `ScreenTitle.tsx`, ADR-061 P3a-1).
 */
export const ar = defineSource({
  back: 'رجوع',
  close: 'إغلاق',
})

export const en = defineLocale<typeof ar, 'en'>()({
  back: 'Back',
  close: 'Close',
})

export const navigationCatalogue = createCatalogue(ar, { en })

export const navigationStrings = navigationCatalogue.bind('ar')

export function useNavigationStrings() {
  const { locale } = useLocale()
  return navigationCatalogue.bind(locale)
}
