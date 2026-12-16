import {
  createCatalogue,
  defineLocale,
  defineSource,
  type LocaleCode,
} from '@hawaleak/i18n'
import { currentLocale } from './current'

/**
 * Display text the shared helpers in `lib/` build from API data: distances,
 * open status, hours, counts, search sections, the access block, build info
 * and the owner status/hours lines (ADR-061 P3a, libs).
 */
export const ar = defineSource({
  meters: 'م',
  km: 'كم',
  crowd: { LOW: 'هادئ الآن', MODERATE: 'ازدحام متوسط', HIGH: 'مزدحم جداً' },
  weekdays: {
    d0: 'الأحد',
    d1: 'الاثنين',
    d2: 'الثلاثاء',
    d3: 'الأربعاء',
    d4: 'الخميس',
    d5: 'الجمعة',
    d6: 'السبت',
  },
  am: 'ص',
  pm: 'م',
  open: {
    unknown: 'المواعيد غير متاحة',
    allDay: 'فاتح 24 ساعة',
    closingIn: 'هيقفل بعد {minutes} دقيقة',
    openWord: 'فاتح',
    closedWord: 'مقفول',
    closes: 'يقفل {time}',
    opens: 'يفتح {when}',
    openNow: 'فاتح دلوقتي',
  },
  separator: ' · ',
  hours24: '24 ساعة',
  delivers: 'بيوصّل',
  updated: {
    today: 'النهارده',
    yesterday: 'امبارح',
    daysAgo: {
      zero: 'من {count} يوم',
      one: 'من {count} يوم',
      two: 'من {count} يوم',
      few: 'من {count} يوم',
      many: 'من {count} يوم',
      other: 'من {count} يوم',
    },
    monthsAgo: {
      zero: 'من {count} شهر',
      one: 'من {count} شهر',
      two: 'من {count} شهر',
      few: 'من {count} شهر',
      many: 'من {count} شهر',
      other: 'من {count} شهر',
    },
  },
  hours: {
    dayOff: 'إجازة',
    range: '{from} - {to}',
    rangeJoin: ' ، ',
  },
  counts: {
    places: {
      zero: '{count} مكان',
      one: 'مكان واحد',
      two: 'مكانين',
      few: '{count} أماكن',
      many: '{count} مكان',
      other: '{count} مكان',
    },
    doctors: {
      zero: '{count} دكتور',
      one: 'دكتور واحد',
      two: 'دكتورين',
      few: '{count} دكاترة',
      many: '{count} دكتور',
      other: '{count} دكتور',
    },
    noPlaces: 'لسه مفيش أماكن',
  },
  search: {
    places: 'أماكن',
    offerings: 'أماكن بتقدّمها',
    doctors: 'دكاترة',
  },
  access: {
    units: { APARTMENT: 'شقة', SHOP: 'محل', OFFICE: 'مكتب', OTHER: 'وحدة' },
    number: 'رقم {number}',
    building: 'المبنى',
    address: 'العنوان',
    entrance: 'المدخل',
    floorAndUnit: 'الدور والوحدة',
    floor: 'الدور',
    unit: 'الوحدة',
    landmark: 'علامة مميزة',
    notes: 'ملاحظات الوصول',
    join: '، ',
    floorLevel: 'الدور {level}',
    basementLevel: 'البدروم {level}',
  },
  build: {
    version: 'الإصدار {version} · بناء {build}',
    embedded: 'مدمج',
    update: 'التحديث: {value}',
    channel: 'القناة: {value}',
    runtime: 'نسخة التشغيل: {value}',
    updateDate: 'تاريخ التحديث: {value}',
  },
  owner: {
    untilHour: 'ساعة',
    untilThreeHours: '3 ساعات',
    untilEndOfDay: 'لحد آخر النهارده',
    overrideToday: 'متسجل: {word} لحد {time}',
    overrideTomorrow: 'متسجل: {word} لحد بكرة {time}',
    pickDate: 'اختار التاريخ',
    endBeforeStart: 'تاريخ النهاية قبل تاريخ البداية',
    sameTime: 'وقت الفتح والقفل مينفعش يبقوا نفس الوقت',
    dateRange: '{from} ← {to}',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  meters: 'm',
  km: 'km',
  crowd: { LOW: 'Quiet now', MODERATE: 'Moderately busy', HIGH: 'Very busy' },
  weekdays: {
    d0: 'Sunday',
    d1: 'Monday',
    d2: 'Tuesday',
    d3: 'Wednesday',
    d4: 'Thursday',
    d5: 'Friday',
    d6: 'Saturday',
  },
  am: 'AM',
  pm: 'PM',
  open: {
    unknown: 'Hours not available',
    allDay: 'Open 24 hours',
    closingIn: 'Closes in {minutes} min',
    openWord: 'Open',
    closedWord: 'Closed',
    closes: 'Closes {time}',
    opens: 'Opens {when}',
    openNow: 'Open now',
  },
  separator: ' · ',
  hours24: '24 hours',
  delivers: 'Delivers',
  updated: {
    today: 'today',
    yesterday: 'yesterday',
    daysAgo: { one: '{count} day ago', other: '{count} days ago' },
    monthsAgo: { one: '{count} month ago', other: '{count} months ago' },
  },
  hours: {
    dayOff: 'Day off',
    range: '{from} – {to}',
    rangeJoin: ', ',
  },
  counts: {
    places: { one: '1 place', other: '{count} places' },
    doctors: { one: '1 doctor', other: '{count} doctors' },
    noPlaces: 'No places yet',
  },
  search: {
    places: 'Places',
    offerings: 'Places that offer it',
    doctors: 'Doctors',
  },
  access: {
    units: {
      APARTMENT: 'Apartment',
      SHOP: 'Shop',
      OFFICE: 'Office',
      OTHER: 'Unit',
    },
    number: 'No. {number}',
    building: 'Building',
    address: 'Address',
    entrance: 'Entrance',
    floorAndUnit: 'Floor and unit',
    floor: 'Floor',
    unit: 'Unit',
    landmark: 'Landmark',
    notes: 'Access notes',
    join: ', ',
    floorLevel: 'Floor {level}',
    basementLevel: 'Basement {level}',
  },
  build: {
    version: 'Version {version} · build {build}',
    embedded: 'built-in',
    update: 'Update: {value}',
    channel: 'Channel: {value}',
    runtime: 'Runtime: {value}',
    updateDate: 'Update date: {value}',
  },
  owner: {
    untilHour: '1 hour',
    untilThreeHours: '3 hours',
    untilEndOfDay: 'Until end of day',
    overrideToday: 'Set: {word} until {time}',
    overrideTomorrow: 'Set: {word} until tomorrow {time}',
    pickDate: 'Pick the date',
    endBeforeStart: 'The end date is before the start date',
    sameTime: 'Opening and closing can’t be the same time',
    dateRange: '{from} → {to}',
  },
})

export const formatCatalogue = createCatalogue(ar, { en })

/** The helpers' text in `locale` (default: the saved language). */
export const formatText = (locale: LocaleCode = currentLocale()) =>
  formatCatalogue.bind(locale)

/** Weekday name, 0 = Sunday. */
export const weekdayName = (
  day: number,
  locale: LocaleCode = currentLocale(),
): string => {
  const w = formatText(locale).weekdays
  return [w.d0, w.d1, w.d2, w.d3, w.d4, w.d5, w.d6][day] ?? ''
}
