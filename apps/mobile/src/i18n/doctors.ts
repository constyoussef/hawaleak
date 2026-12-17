import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

export const ar = defineSource({
  // Doctor detail screen
  back: 'رجوع',
  loadErrorTitle: 'تعذر تحميل الدكتور',
  doctorNotFound: 'الدكتور غير موجود',
  noClinicsRegistered: 'مش متسجل في عيادة دلوقتي',
  call: 'اتصل',
  callA11y: 'اتصال بـ {name}',
  whatsapp: 'واتساب',
  route: 'الطريق',
  feeFreeA11y: 'الكشف مجاني',
  feeAmountA11y: 'الكشف {fee}ج',
  feeLabel: 'الكشف',
  freeLabel: 'مجاني',
  currencyUnit: 'ج',
  openClinicA11y: 'فتح {clinicName}',
  bookingByPhone: 'الحجز بالتليفون',
  hoursHeading: 'المواعيد',
  hoursNotRegistered: 'المواعيد مش متسجلة',
  todayWithDay: 'النهارده ({day})',

  // Doctors list screen
  allDoctorsTitle: 'كل الدكاترة',
  specialtyDoctorsTitle: 'دكاترة {specialty}',
  doctorsFallbackNoun: 'دكاترة',
  doctorsCount: '{total} دكتور',
  todayChip: 'بيكشف النهارده',
  locationSortNote: 'فعّل الموقع علشان نرتّب بالأقرب',
  emptyTodayTitle: 'مفيش {what} بيكشفوا النهارده',
  emptyAllTitle: 'لسه مفيش {what} متسجلين',
  emptyHelper: 'جرّب تشيل الفلتر علشان تشوف دكاترة أكتر.',
  clearFilters: 'شيل الفلتر',

  // DoctorsTodayCard
  todayKicker: 'النهارده',
  doctorsTodayTitle: 'دكاترة بيكشفوا النهارده',

  // PlaceDoctors
  sectionTitle: 'الدكاترة',
  noPlaceDoctors: 'لسه مفيش دكاترة متسجلين هنا',
  editDoctorA11y: 'تعديل الدكتور',
  addDoctorButton: '+ ضيف دكتور',
})

export const en = defineLocale<typeof ar, 'en'>()({
  back: 'Back',
  loadErrorTitle: 'Could not load doctor',
  doctorNotFound: 'Doctor not found',
  noClinicsRegistered: 'Not registered at a clinic right now',
  call: 'Call',
  callA11y: 'Call {name}',
  whatsapp: 'WhatsApp',
  route: 'Directions',
  feeFreeA11y: 'Free consultation',
  feeAmountA11y: 'Fee {fee} EGP',
  feeLabel: 'Fee',
  freeLabel: 'Free',
  currencyUnit: 'EGP',
  openClinicA11y: 'Open {clinicName}',
  bookingByPhone: 'Book by phone',
  hoursHeading: 'Hours',
  hoursNotRegistered: 'Hours not listed',
  todayWithDay: 'Today ({day})',

  allDoctorsTitle: 'All doctors',
  specialtyDoctorsTitle: '{specialty} doctors',
  doctorsFallbackNoun: 'doctors',
  doctorsCount: '{total} doctors',
  todayChip: 'Seeing patients today',
  locationSortNote: 'Enable location to sort by nearest',
  emptyTodayTitle: 'No {what} seeing patients today',
  emptyAllTitle: 'No {what} listed yet',
  emptyHelper: 'Try clearing the filter to see more doctors.',
  clearFilters: 'Clear filter',

  todayKicker: 'Today',
  doctorsTodayTitle: 'Doctors seeing patients today',

  sectionTitle: 'Doctors',
  noPlaceDoctors: 'No doctors listed here yet',
  editDoctorA11y: 'Edit doctor',
  addDoctorButton: '+ Add doctor',
})

export const doctorsCatalogue = createCatalogue(ar, { en })
export const doctorsStrings = doctorsCatalogue.bind('ar')

export function useDoctorsStrings() {
  const { locale } = useLocale()
  return doctorsCatalogue.bind(locale)
}
