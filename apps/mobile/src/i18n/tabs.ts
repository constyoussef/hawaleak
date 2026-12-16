import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for the bottom tab bar (`app/(tabs)/_layout.tsx`, ADR-061 P3a-1).
 */
export const ar = defineSource({
  home: 'الرئيسية',
  map: 'الخريطة',
  saved: 'المحفوظات',
  profile: 'حسابي',
})

export const en = defineLocale<typeof ar, 'en'>()({
  home: 'Home',
  map: 'Map',
  saved: 'Saved',
  profile: 'Account',
})

export const tabsCatalogue = createCatalogue(ar, { en })

export const tabsStrings = tabsCatalogue.bind('ar')

export function useTabsStrings() {
  const { locale } = useLocale()
  return tabsCatalogue.bind(locale)
}
