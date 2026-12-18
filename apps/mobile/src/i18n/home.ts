import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for Home (`app/(tabs)/index.tsx`, `CategoryGrid.tsx`,
 * `SavedStrip.tsx`, `LocationRow.tsx`, ADR-061 P3a-2).
 */
export const ar = defineSource({
  areaButtonLabel: 'المنطقة: {name}',
  areaButtonHint: 'غيّر المنطقة',
  searchPlaceholder: 'دوا، أكل، دكتور، حلاق…',
  emptyAreaTitle: 'لسه مفيش أماكن في المنطقة دي.',
  aroundYouTitle: 'كل اللي حواليك',
  openNowTitle: 'فاتح دلوقتي قريب منك',
  allAction: 'الكل',
  noOpenTitle: 'مفيش أماكن فاتحة دلوقتي.',
  noOpenHelper: 'جرّب تدوّر باسم المكان أو النوع.',
  searchAction: 'ابحث',
  savedTitle: 'اللي حفظته',
  locationPrompt: 'شغّل الموقع عشان تشوف الأقرب ليك',
  locationTurnOn: 'شغّل',
  locationSettings: 'الإعدادات',
  grid: {
    soon: 'جاي قريب',
    doctors: 'دكاترة',
    commaSeparator: '، ',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  areaButtonLabel: 'Area: {name}',
  areaButtonHint: 'Change area',
  searchPlaceholder: 'Medicine, food, doctor, barber…',
  emptyAreaTitle: 'No places in this area yet.',
  aroundYouTitle: 'Everything around you',
  openNowTitle: 'Open now near you',
  allAction: 'All',
  noOpenTitle: 'Nothing is open right now.',
  noOpenHelper: 'Try searching by place name or category.',
  searchAction: 'Search',
  savedTitle: 'Saved',
  locationPrompt: "Turn on location to see what's closest",
  locationTurnOn: 'Turn on',
  locationSettings: 'Settings',
  grid: {
    soon: 'Coming soon',
    doctors: 'Doctors',
    commaSeparator: ', ',
  },
})

export const homeCatalogue = createCatalogue(ar, { en })

export const homeStrings = homeCatalogue.bind('ar')

export function useHomeStrings() {
  const { locale } = useLocale()
  return homeCatalogue.bind(locale)
}
