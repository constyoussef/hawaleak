import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for Saved places (`app/saved.tsx`, ADR-061 P3a-1).
 */
export const ar = defineSource({
  title: 'المحفوظات',
  emptyTitle: 'لسه محفظتش أماكن.',
  emptyHelper: 'اضغط على علامة الحفظ في أي مكان علشان تلاقيه هنا.',
  emptyAction: 'دوّر على مكان',
  removeSaved: 'إزالة من المحفوظات',
  section: {
    title: 'المحفوظات',
    hint: 'احفظ أي مكان وهتلاقيه هنا.',
    seeAll: 'عرض الكل ({n})',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  title: 'Saved',
  emptyTitle: 'No saved places yet.',
  emptyHelper: 'Tap the save icon on any place to find it here.',
  emptyAction: 'Find a place',
  removeSaved: 'Remove from saved',
  section: {
    title: 'Saved',
    hint: 'Save a place and it will show up here.',
    seeAll: 'See all ({n})',
  },
})

export const savedCatalogue = createCatalogue(ar, { en })

export const savedStrings = savedCatalogue.bind('ar')

export function useSavedStrings() {
  const { locale } = useLocale()
  return savedCatalogue.bind(locale)
}
