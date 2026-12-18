import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for search (`app/search.tsx` and `HomeSearch.tsx`,
 * ADR-061 P3a-1).
 */
export const ar = defineSource({
  homeSearchLabel: 'ابحث',
  back: 'رجوع',
  placeholder: 'ابحث عن مكان أو حاجة…',
  chips: {
    openNow: 'فاتح دلوقتي',
    delivery: 'بيوصّل',
    open24h: '24 ساعة',
  },
  shortcutsTitle: 'تدوّر على إيه؟',
  recent: {
    title: 'عمليات بحث سابقة',
    clear: 'مسح الكل',
    remove: 'شيل "{query}" من عمليات البحث',
  },
  browseInstead: 'دوّر في الأقسام',
  allResults: 'كل النتايج',
  offersPrefix: 'بيقدّم: {offerings}',
  emptyTitle: 'مفيش نتايج لـ "{query}"',
  emptyFilteredTitle: 'مفيش أماكن بالفلاتر دي',
  emptyFilteredHelper: 'جرّب تشيل الفلاتر أو تكتب كلمة تانية.',
  emptyDefaultHelper: 'جرّب كلمة تانية أو اسم النوع، زي صيدلية أو دكتور.',
  clearFilters: 'شيل الفلاتر',
  clearSearch: 'امسح البحث',
})

export const en = defineLocale<typeof ar, 'en'>()({
  homeSearchLabel: 'Search',
  back: 'Back',
  placeholder: 'Search for a place or need…',
  chips: {
    openNow: 'Open now',
    delivery: 'Delivers',
    open24h: 'Open 24h',
  },
  shortcutsTitle: 'What are you looking for?',
  recent: {
    title: 'Recent searches',
    clear: 'Clear all',
    remove: 'Remove "{query}" from recent searches',
  },
  browseInstead: 'Browse categories',
  allResults: 'All results',
  offersPrefix: 'Offers: {offerings}',
  emptyTitle: 'No results for "{query}"',
  emptyFilteredTitle: 'No places match these filters',
  emptyFilteredHelper: 'Try removing filters or searching for something else.',
  emptyDefaultHelper: 'Try another word or a category name, like pharmacy or doctor.',
  clearFilters: 'Clear filters',
  clearSearch: 'Clear search',
})

export const searchCatalogue = createCatalogue(ar, { en })

export const searchStrings = searchCatalogue.bind('ar')

export function useSearchStrings() {
  const { locale } = useLocale()
  return searchCatalogue.bind(locale)
}
