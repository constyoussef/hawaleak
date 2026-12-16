import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for area selection (`app/areas.tsx`, `AreaList.tsx`,
 * `NoAreaPanel.tsx`, ADR-061 P3a-1).
 */
export const ar = defineSource({
  screenTitle: 'المنطقة',
  screenSubtitle: 'الأماكن والدكاترة بتظهر للمنطقة اللي تختارها.',
  emptyTitle: 'حواليك لسه مش متاح في أي منطقة.',
  emptyHelper: 'بنجهّز أول المناطق دلوقتي.',
  list: {
    hereNow: 'إنت فيها',
    aboutAway: 'على بعد حوالي {distance}',
    collectingStaffOnly: 'لسه بنجمّع أماكنها (فريق العمل بس)',
    selectedSuffix: '، مختارة',
    commaSeparator: '، ',
  },
  noArea: {
    outsideTitle: 'حواليك لسه مش في منطقتك',
    pickTitle: 'اختار منطقتك',
    pickHelper: 'اختار المنطقة اللي عايز تشوف أماكنها.',
    outsideAway: '، على بعد حوالي {distance}',
    outsideNearest: 'أقرب منطقة ليك {name}{away}. تقدر تتفرّج على أماكنها.',
    outsideFallback: 'تقدر تتفرّج على المناطق المتاحة دلوقتي.',
    availableAreas: 'المناطق المتاحة',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  screenTitle: 'Area',
  screenSubtitle: 'Places and doctors are shown for the area you pick.',
  emptyTitle: 'Hawaleak is not available in any area yet.',
  emptyHelper: 'We are preparing the first areas now.',
  list: {
    hereNow: 'You are here',
    aboutAway: 'About {distance} away',
    collectingStaffOnly: 'Still collecting places (team only)',
    selectedSuffix: ', selected',
    commaSeparator: ', ',
  },
  noArea: {
    outsideTitle: 'Hawaleak is not in your area yet',
    pickTitle: 'Choose your area',
    pickHelper: 'Choose the area whose places you want to see.',
    outsideAway: ', about {distance} away',
    outsideNearest: 'Your nearest area is {name}{away}. You can still browse its places.',
    outsideFallback: 'You can browse the areas available right now.',
    availableAreas: 'Available areas',
  },
})

export const areasCatalogue = createCatalogue(ar, { en })

export const areasStrings = areasCatalogue.bind('ar')

export function useAreasStrings() {
  const { locale } = useLocale()
  return areasCatalogue.bind(locale)
}
