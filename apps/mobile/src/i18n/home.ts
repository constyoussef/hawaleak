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
  categoriesLabel: 'الأقسام',
  filters: {
    label: 'فلاتر سريعة',
    openNow: 'فاتح دلوقتي',
    delivers: 'بيوصّل',
    open24h: '24 ساعة',
  },
  night: {
    kicker: 'بالليل',
    title: 'صيدليات فاتحة دلوقتي',
    all: 'كل الصيدليات الفاتحة',
  },
  recent: { title: 'دوّرت قبل كده على', clear: 'مسح', clearLabel: 'امسح عمليات البحث السابقة' },
  deliveryTitle: 'بيوصّلوا لحد عندك',
  ask: {
    title: 'مش لاقي اللي محتاجه؟',
    subtitle: 'اسأل حوالَيك وهو يدوّر لك.',
    example1: 'أقرب صيدلية فاتحة دلوقتي',
    example2: 'مطعم بيوصّل لحد البيت',
    example3: 'حلاق فاتح دلوقتي',
  },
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
  categoriesLabel: 'Categories',
  filters: {
    label: 'Quick filters',
    openNow: 'Open now',
    delivers: 'Delivers',
    open24h: 'Open 24h',
  },
  night: {
    kicker: 'At night',
    title: 'Pharmacies open now',
    all: 'All open pharmacies',
  },
  recent: { title: 'You searched for', clear: 'Clear', clearLabel: 'Clear recent searches' },
  deliveryTitle: 'Delivering to you',
  ask: {
    title: "Can't find what you need?",
    subtitle: 'Ask Hawaleak and it will look for you.',
    example1: 'Nearest pharmacy open now',
    example2: 'Restaurant that delivers home',
    example3: 'Barber open now',
  },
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
