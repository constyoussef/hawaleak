import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

export const ar = defineSource({
  // Category screen fallback
  categoryNotFound: 'النوع ده مش موجود.',
  back: 'رجوع',

  // Place detail screen
  loadErrorTitle: 'تعذر تحميل المكان',
  placeNotFound: 'المكان غير موجود',
  removeFromSaved: 'إزالة من المحفوظات',
  save: 'حفظ',
  hoursSection: 'المواعيد',
  servicesSection: 'الخدمات',
  detailsSection: 'تفاصيل',
  offersHeading: 'بيقدّم',
  menuHeading: 'المنيو',
  tapToViewMenu: 'اضغط لعرض المنيو',
  openMenuA11y: 'فتح المنيو',
  openMenuButton: 'افتح المنيو',
  close: 'إغلاق',
  howToReach: 'إزاي توصل',
  addressLabel: 'العنوان',
  directionsTo: 'الاتجاهات إلى {address}',
  lastUpdated: 'آخر تحديث: {label}',
  call: 'اتصل',
  callPlaceA11y: 'اتصال بـ {name}',
  whatsapp: 'واتساب',
  directions: 'الاتجاهات',
  open24Hours: '24 ساعة',
  delivers: 'بيوصّل',
  acceptsCards: 'بيقبل كارت',
  priceUnder: 'أقل من {n}ج',
  priceBetween: '{from}-{to}ج',
  priceOver: 'أكثر من {n}ج',
  share: 'مشاركة',
  detailsHeading: 'التفاصيل',
  placeHeading: 'المكان',
  phoneLabel: 'رقم التليفون',
  whatsappPlaceA11y: 'واتساب {name}',
  directionsPlaceA11y: 'الاتجاهات إلى {name}',
  callNumberA11y: 'اتصال بالرقم {phone}',

  // CategoryTiles
  doctorsTile: 'دكاترة',

  // HoursSection
  hoursUnavailable: 'المواعيد غير متاحة',
  todayWithDay: 'النهارده ({day})',
  tomorrowWithDay: 'بكره ({day})',
  hideHours: 'إخفاء',
  allWeekDays: 'كل أيام الأسبوع',

  // NightPharmacyCard
  nightKicker: 'بالليل',
  nightPharmaciesTitle: 'صيدليات فاتحة دلوقتي',

  // StatusBlock
  approxDistance: 'حوالي {distance}',
  commaSeparator: '، ',
})

export const en = defineLocale<typeof ar, 'en'>()({
  categoryNotFound: 'This category does not exist.',
  back: 'Back',

  loadErrorTitle: 'Could not load place',
  placeNotFound: 'Place not found',
  removeFromSaved: 'Remove from saved',
  save: 'Save',
  hoursSection: 'Hours',
  servicesSection: 'Services',
  detailsSection: 'Details',
  offersHeading: 'Offers',
  menuHeading: 'Menu',
  tapToViewMenu: 'Tap to view menu',
  openMenuA11y: 'Open menu',
  openMenuButton: 'Open menu',
  close: 'Close',
  howToReach: 'How to get there',
  addressLabel: 'Address',
  directionsTo: 'Directions to {address}',
  lastUpdated: 'Last updated: {label}',
  call: 'Call',
  callPlaceA11y: 'Call {name}',
  whatsapp: 'WhatsApp',
  directions: 'Directions',
  open24Hours: '24 hours',
  delivers: 'Delivers',
  acceptsCards: 'Accepts cards',
  priceUnder: 'Under {n} EGP',
  priceBetween: '{from}–{to} EGP',
  priceOver: 'Over {n} EGP',
  share: 'Share',
  detailsHeading: 'Details',
  placeHeading: 'Place',
  phoneLabel: 'Phone number',
  whatsappPlaceA11y: 'WhatsApp {name}',
  directionsPlaceA11y: 'Directions to {name}',
  callNumberA11y: 'Call {phone}',

  doctorsTile: 'Doctors',

  hoursUnavailable: 'Hours unavailable',
  todayWithDay: 'Today ({day})',
  tomorrowWithDay: 'Tomorrow ({day})',
  hideHours: 'Hide',
  allWeekDays: 'All week days',

  nightKicker: 'At night',
  nightPharmaciesTitle: 'Pharmacies open now',

  approxDistance: 'About {distance}',
  commaSeparator: ', ',
})

export const placeCatalogue = createCatalogue(ar, { en })
export const placeStrings = placeCatalogue.bind('ar')

export function usePlaceStrings() {
  const { locale } = useLocale()
  return placeCatalogue.bind(locale)
}
