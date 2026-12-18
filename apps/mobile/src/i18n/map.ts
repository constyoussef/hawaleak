import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for Map (`app/(tabs)/map.tsx`, `MapFilterBar.tsx`,
 * `MapHeader.tsx`, `MapPlaceCard.tsx`, ADR-061 P3a-2).
 */
export const ar = defineSource({
  searchPlaceholder: 'دوا، أكل، دكتور…',
  searchLabel: 'ابحث',
  openNowChip: 'فاتح دلوقتي',
  emptyTitle: 'مفيش أماكن مطابقة',
  emptyFilteredHelper: 'جرّب تشيل فلتر علشان تشوف أماكن أكتر.',
  emptyDefaultHelper: 'جرّب تدوّر باسم المكان.',
  clearFilters: 'شيل الفلاتر',
  searchAction: 'ابحث',
  tooWideBanner: 'قرّب الخريطة عشان تشوف الأماكن',
  truncatedBanner: 'في أماكن كتير هنا، قرّب أكتر عشان تشوفها كلها',
  loadErrorBanner: 'مقدرناش نجيب الأماكن.',
  retryAction: 'إعادة المحاولة',
  noFilteredMapBanner: 'مفيش أماكن مطابقة على الخريطة.',
  recenterLabel: 'مكاني',
  searchingNearby: 'بندوّر على الأماكن اللي حواليك…',
  locationTurnOn: 'شغّل الموقع',
  locationSettings: 'الإعدادات',
  card: {
    close: 'إغلاق',
    directions: 'الاتجاهات',
    removeSaved: 'إزالة من المحفوظات',
    save: 'حفظ',
    details: 'التفاصيل',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  searchPlaceholder: 'Medicine, food, doctor…',
  searchLabel: 'Search',
  openNowChip: 'Open now',
  emptyTitle: 'No matching places',
  emptyFilteredHelper: 'Try removing a filter to see more places.',
  emptyDefaultHelper: 'Try searching by place name.',
  clearFilters: 'Clear filters',
  searchAction: 'Search',
  tooWideBanner: 'Zoom in to see places on the map',
  truncatedBanner: 'Many places here — zoom in to see all of them',
  loadErrorBanner: 'Could not load places.',
  retryAction: 'Retry',
  noFilteredMapBanner: 'No matching places on the map.',
  recenterLabel: 'My location',
  searchingNearby: 'Looking for places around you…',
  locationTurnOn: 'Turn on location',
  locationSettings: 'Settings',
  card: {
    close: 'Close',
    directions: 'Directions',
    removeSaved: 'Remove from saved',
    save: 'Save',
    details: 'Details',
  },
})

export const mapCatalogue = createCatalogue(ar, { en })

export const mapStrings = mapCatalogue.bind('ar')

export function useMapStrings() {
  const { locale } = useLocale()
  return mapCatalogue.bind(locale)
}
