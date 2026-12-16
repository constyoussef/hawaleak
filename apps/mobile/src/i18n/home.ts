import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for Home (`app/(tabs)/index.tsx`, `CategoryGrid.tsx`,
 * `Slogan.tsx`, ADR-061 P3a-2).
 */
export const ar = defineSource({
  areaButtonLabel: 'المنطقة: {name}',
  areaButtonHint: 'غيّر المنطقة',
  searchPlaceholder: 'دوا، أكل، دكتور، حلاق…',
  emptyAreaTitle: 'لسه مفيش أماكن في المنطقة دي.',
  aroundYouTitle: 'كل اللي حواليك',
  kickerBusiest: 'الأكتر فتح دلوقتي',
  kickerDaytime: 'الأنسب دلوقتي، بالنهار',
  kickerNight: 'الأنسب دلوقتي، بالليل',
  openNowTitle: 'فاتح دلوقتي قريب منك',
  allAction: 'الكل',
  noOpenTitle: 'مفيش أماكن فاتحة دلوقتي.',
  noOpenHelper: 'جرّب تدوّر باسم المكان أو النوع.',
  searchAction: 'ابحث',
  grid: {
    soon: 'جاي قريب',
    doctors: 'دكاترة',
    comingSoonHeader: 'جاي قريب في منطقتك',
    commaSeparator: '، ',
  },
  slogan: {
    line1: 'محتاج حاجة؟',
    line2: 'هتلاقيها حواليك.',
    full: 'محتاج حاجة؟ هتلاقيها حواليك.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  areaButtonLabel: 'Area: {name}',
  areaButtonHint: 'Change area',
  searchPlaceholder: 'Medicine, food, doctor, barber…',
  emptyAreaTitle: 'No places in this area yet.',
  aroundYouTitle: 'Everything around you',
  kickerBusiest: 'Most open right now',
  kickerDaytime: 'Best right now, daytime',
  kickerNight: 'Best right now, tonight',
  openNowTitle: 'Open now near you',
  allAction: 'All',
  noOpenTitle: 'Nothing is open right now.',
  noOpenHelper: 'Try searching by place name or category.',
  searchAction: 'Search',
  grid: {
    soon: 'Coming soon',
    doctors: 'Doctors',
    comingSoonHeader: 'Coming soon in your area',
    commaSeparator: ', ',
  },
  slogan: {
    line1: 'Need something?',
    line2: 'Find it around you.',
    full: 'Need something? Find it around you.',
  },
})

export const homeCatalogue = createCatalogue(ar, { en })

export const homeStrings = homeCatalogue.bind('ar')

export function useHomeStrings() {
  const { locale } = useLocale()
  return homeCatalogue.bind(locale)
}
