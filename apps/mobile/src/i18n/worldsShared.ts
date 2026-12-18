import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

export const ar = defineSource({
  // ActionBar & CallButton
  directionsTo: 'الاتجاهات إلى {name}',
  call: 'اتصل',
  callPlaceA11y: 'اتصال بـ {name}',
  whatsapp: 'واتساب',
  whatsappPlaceA11y: 'واتساب {name}',
  route: 'الطريق',
  directions: 'الاتجاهات',
  customCallA11y: '{label}، {name}',
  commaSeparator: '، ',
  openDetails: 'فتح التفاصيل',
  rowActionsHint: 'اضغط مطولًا لعرض المزيد من الخيارات',

  // CollectingEmpty
  collectingTitle: 'لسه بنجمع {category}',
  collectingTitleInPlace: 'لسه بنجمع {category} في {place}',
  collectingBody:
    'قريب هتلاقيها هنا. لحد ما ده يحصل، دوّر باسم المكان أو شوف إيه المفتوح دلوقتي.',
  search: 'ابحث',
  openNow: 'فاتح دلوقتي',

  // ListParts
  clearFilters: 'شيل الفلاتر',

  // WorldTopBar
  back: 'رجوع',
  areaButtonLabel: 'المنطقة: {name}',
  areaButtonHint: 'غيّر المنطقة',

  // ProfileShell
  removeFromSaved: 'إزالة من المحفوظات',
  save: 'حفظ',
  hoursHeading: 'المواعيد',
  howToReachHeading: 'إزاي توصل',
  addressHeading: 'العنوان',
  lastUpdated: 'آخر تحديث: {label}',

  // openings.tsx
  open24Hours: '24 ساعة',
  callToAskMedicine: 'اتصل واسأل على الدوا',
  noPharmacyPhone: 'مفيش رقم متسجل للصيدلية دي.',
  servicesHeading: 'الخدمات',
  atmosphereHeading: 'الجو',
  drinkPriceLabel: 'المشروب',
  typeLabel: 'النوع',
  goodForHeading: 'تناسب مين',
  waitLabel: 'الانتظار',
  forWhoLabel: 'لمين',
  pricesLabel: 'الأسعار',
  salonLabel: 'الصالون',
  entryHeading: 'الدخول',
  monthlyPriceLabel: 'الاشتراك الشهري',
  activitiesHeading: 'التمارين',
  subscriptionsHeading: 'أنظمة الاشتراك',
  facilitiesHeading: 'المرافق',
  moreHeading: 'كمان',
  chairsCount: {
    zero: '0 كرسي',
    one: 'كرسي واحد',
    two: 'كرسيين',
    few: '{count} كراسي',
    many: '{count} كرسي',
    other: '{count} كرسي',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  directionsTo: 'Directions to {name}',
  call: 'Call',
  callPlaceA11y: 'Call {name}',
  whatsapp: 'WhatsApp',
  whatsappPlaceA11y: 'WhatsApp {name}',
  route: 'Directions',
  directions: 'Directions',
  customCallA11y: '{label}, {name}',
  commaSeparator: ', ',
  openDetails: 'Open details',
  rowActionsHint: 'Long press for more actions',

  collectingTitle: 'Still collecting {category}',
  collectingTitleInPlace: 'Still collecting {category} in {place}',
  collectingBody:
    'You will find them here soon. In the meantime, search by place name or see what is open now.',
  search: 'Search',
  openNow: 'Open now',

  clearFilters: 'Clear filters',

  back: 'Back',
  areaButtonLabel: 'Area: {name}',
  areaButtonHint: 'Change area',

  removeFromSaved: 'Remove from saved',
  save: 'Save',
  hoursHeading: 'Hours',
  howToReachHeading: 'How to get there',
  addressHeading: 'Address',
  lastUpdated: 'Last updated: {label}',

  open24Hours: '24 hours',
  callToAskMedicine: 'Call to ask about medicine',
  noPharmacyPhone: 'No phone number listed for this pharmacy.',
  servicesHeading: 'Services',
  atmosphereHeading: 'Atmosphere',
  drinkPriceLabel: 'Drinks',
  typeLabel: 'Type',
  goodForHeading: 'Good for',
  waitLabel: 'Wait',
  forWhoLabel: 'For',
  pricesLabel: 'Prices',
  salonLabel: 'Salon',
  entryHeading: 'Entry',
  monthlyPriceLabel: 'Monthly fee',
  activitiesHeading: 'Workouts',
  subscriptionsHeading: 'Plans',
  facilitiesHeading: 'Facilities',
  moreHeading: 'More',
  chairsCount: {
    one: '1 chair',
    other: '{count} chairs',
  },
})

export const worldsSharedCatalogue = createCatalogue(ar, { en })
export const worldsSharedStrings = worldsSharedCatalogue.bind('ar')

export function useWorldsSharedStrings() {
  const { locale } = useLocale()
  return worldsSharedCatalogue.bind(locale)
}
